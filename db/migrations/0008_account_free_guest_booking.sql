-- Account-free guest booking lifecycle.
begin;
alter table public.projects alter column client_id drop not null;
alter table public.guest_booking_requests
  add column if not exists access_token_hash text,
  add column if not exists access_token_expires_at timestamptz;
create unique index if not exists guest_booking_access_token_hash_unique
  on public.guest_booking_requests(access_token_hash)
  where access_token_hash is not null;
create index if not exists guest_booking_access_token_expiry_idx
  on public.guest_booking_requests(access_token_expires_at)
  where access_token_hash is not null;
create or replace function public.create_booking_hold_auto(
  p_client_id uuid,
  p_project_id uuid,
  p_invoice_id uuid,
  p_deposit_required_ngn numeric
)
returns table(booking_request_id uuid, hold_expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking_id uuid := gen_random_uuid();
  v_existing_booking_id uuid;
  v_reused_pending boolean := false;
  v_expiry timestamptz := now() + interval '15 minutes';
  v_segment record;
  v_req record;
  v_resource_id uuid;
  v_i integer;
  v_count integer;
  v_alloc_start timestamptz;
  v_alloc_end timestamptz;
  v_local_start timestamp;
  v_local_end timestamp;
  v_has_weekly boolean;
begin
  if p_project_id is null then
    raise exception 'Project is required.' using errcode = '22004';
  end if;
  if p_deposit_required_ngn is null or p_deposit_required_ngn <= 0 then
    raise exception 'A positive approved deposit amount is required.' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_project_id::text, 0));

  if not exists (
    select 1 from public.projects p
    where p.id = p_project_id
      and (p.client_id = p_client_id or (p.client_id is null and p_client_id is null))
  ) then
    raise exception 'Project does not belong to this client.' using errcode = '42501';
  end if;

  -- Release expired holds before allocating new resources, in this transaction.
  perform public.expire_booking_holds(500);

  if not exists (
    select 1 from public.invoices i
    where i.id = p_invoice_id and i.project_id = p_project_id
      and i.deposit_required_ngn = p_deposit_required_ngn
      and i.status in ('issued','part_paid')
  ) then
    raise exception 'A matching issued invoice and deposit amount are required.' using errcode = '22023';
  end if;

  select count(*) into v_count from public.event_segments es where es.project_id = p_project_id;
  if v_count = 0 then
    raise exception 'At least one event segment is required.' using errcode = '22023';
  end if;
  if exists(select 1 from public.event_segments es where es.project_id=p_project_id and es.duration_pending) then
    raise exception 'Management must confirm every event segment duration before a resource hold can be created.' using errcode = '22023';
  end if;

  if not exists (
    select 1
    from public.project_services ps
    join public.service_resource_requirements srr on srr.service_id = ps.service_id and srr.is_required
    where ps.project_id = p_project_id
  ) or exists (
    select 1 from public.project_services ps
    where ps.project_id = p_project_id
      and not exists (
        select 1 from public.service_resource_requirements srr
        where srr.service_id = ps.service_id and srr.is_required
      )
  ) then
    raise exception 'Every service needs configured staff/equipment requirements before booking.'
      using errcode = '22023';
  end if;

  select b.id into v_existing_booking_id
  from public.booking_requests b
  where b.project_id=p_project_id and b.status='pending_request'
  order by b.created_at desc
  limit 1
  for update;

  if v_existing_booking_id is not null then
    v_booking_id := v_existing_booking_id;
    v_reused_pending := true;
    update public.booking_requests
      set invoice_id=p_invoice_id,status='slot_held',deposit_due_at=v_expiry,
          deposit_required_ngn=p_deposit_required_ngn,updated_at=now()
    where id=v_booking_id;
  else
    insert into public.booking_requests(id, project_id, invoice_id, status, deposit_due_at, deposit_required_ngn)
    values(v_booking_id, p_project_id, p_invoice_id, 'slot_held', v_expiry, p_deposit_required_ngn);
  end if;

  insert into public.booking_holds(booking_request_id, expires_at)
  values(v_booking_id, v_expiry);

  if v_reused_pending then
    insert into public.booking_events(booking_request_id,from_status,to_status,actor_id,reason)
    values(v_booking_id,'pending_request','slot_held',p_client_id,'Client accepted the quote; resources were held for 15 minutes.');
  end if;

  for v_segment in
    select es.* from public.event_segments es where es.project_id = p_project_id order by es.starts_at
  loop
    v_alloc_start := v_segment.starts_at - make_interval(mins => v_segment.buffer_before_minutes);
    v_alloc_end := v_segment.ends_at + make_interval(mins => v_segment.buffer_after_minutes);

    for v_req in
      select srr.resource_kind, srr.skill, sum(srr.quantity * ps.quantity)::integer as quantity
      from public.project_services ps
      join public.service_resource_requirements srr on srr.service_id = ps.service_id
      where ps.project_id = p_project_id and srr.is_required
      group by srr.resource_kind, srr.skill
    loop
      for v_i in 1..v_req.quantity loop
        v_resource_id := null;
        for v_resource_id in
          select r.id
          from public.resources r
          where r.is_active and r.kind = v_req.resource_kind
            and (
              v_req.skill is null or exists (
                select 1 from public.resource_skills rs
                where rs.resource_id = r.id and lower(rs.skill) = lower(v_req.skill)
              )
            )
            and not exists (
              select 1 from public.resource_allocations ra
              where ra.resource_id = r.id and ra.released_at is null
                and tstzrange(ra.starts_at, ra.ends_at, '[)') && tstzrange(v_alloc_start, v_alloc_end, '[)')
            )
            and not exists (
              select 1 from public.resource_availability_exceptions ex
              where ex.resource_id = r.id and ex.exception_type = 'unavailable'
                and tstzrange(ex.starts_at, ex.ends_at, '[)') && tstzrange(v_alloc_start, v_alloc_end, '[)')
            )
            and (
              (r.kind <> 'staff' and not exists (select 1 from public.resource_weekly_availability wa where wa.resource_id = r.id))
              or exists (
                select 1 from public.resource_weekly_availability wa
                where wa.resource_id = r.id
                  and wa.day_of_week = extract(dow from (v_segment.starts_at at time zone wa.timezone))::smallint
                  and (wa.valid_from is null or wa.valid_from <= (v_segment.starts_at at time zone wa.timezone)::date)
                  and (wa.valid_until is null or wa.valid_until >= (v_segment.ends_at at time zone wa.timezone)::date)
                  and wa.starts_at <= (v_segment.starts_at at time zone wa.timezone)::time
                  and wa.ends_at >= (v_segment.ends_at at time zone wa.timezone)::time
              )
            )
          order by (
            select count(*) from public.resource_allocations used
            where used.resource_id = r.id and used.released_at is null and used.ends_at > now()
          ), r.name
          for update of r skip locked
          limit 1
        loop
          exit;
        end loop;

        if v_resource_id is null then
          raise exception 'No available % resource matching skill % for event segment %.',
            v_req.resource_kind, coalesce(v_req.skill, 'any'), v_segment.label
            using errcode = '23P01';
        end if;

        insert into public.resource_allocations(
          resource_id, event_segment_id, booking_request_id, allocation_kind, starts_at, ends_at
        ) values (
          v_resource_id, v_segment.id, v_booking_id, 'hold', v_alloc_start, v_alloc_end
        );
      end loop;
    end loop;
  end loop;

  return query select v_booking_id, v_expiry;
exception
  when exclusion_violation then
    raise exception 'A required resource was booked at the same time. Refresh availability and try again.'
      using errcode = '23P01';
end;
$$;
create or replace function public.expire_booking_holds(p_batch_size integer default 100)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking record;
  v_count integer := 0;
begin
  for v_booking in
    select h.booking_request_id,b.status,p.client_email,p.project_ref
    from public.booking_holds h
    join public.booking_requests b on b.id=h.booking_request_id
    join public.projects p on p.id=b.project_id
    where h.released_at is null
      and h.expires_at <= now()
      and b.status in ('slot_held','deposit_pending')
    order by h.expires_at
    for update of h,b skip locked
    limit greatest(1,least(p_batch_size,500))
  loop
    update public.resource_allocations
      set released_at=now()
    where booking_request_id=v_booking.booking_request_id and released_at is null;

    update public.booking_holds
      set released_at=now()
    where booking_request_id=v_booking.booking_request_id and released_at is null;

    update public.booking_requests
      set status='expired',updated_at=now()
    where id=v_booking.booking_request_id;

    insert into public.booking_events(booking_request_id,from_status,to_status,reason)
    values(v_booking.booking_request_id,v_booking.status,'expired','The booking hold expired before payment verification was completed.');

    if v_booking.client_email is not null then
      insert into public.notification_outbox(recipient_email,template_key,payload)
      values(v_booking.client_email,'booking_hold_expired',
        jsonb_build_object('title','Your GTECH booking hold expired','message','The payment verification window for project '||v_booking.project_ref||' expired before the required deposit was verified. Contact GTECH to recheck availability.'));
    end if;

    v_count:=v_count+1;
  end loop;
  return v_count;
end;
$$;
commit;
