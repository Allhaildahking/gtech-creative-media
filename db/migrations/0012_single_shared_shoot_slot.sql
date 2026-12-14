-- Reserve the shared GTECH shoot slot once per shoot, regardless of selected services or their unit quantities.
begin;
CREATE OR REPLACE FUNCTION public.create_booking_hold_auto(p_client_id uuid, p_project_id uuid, p_invoice_id uuid, p_deposit_required_ngn numeric)
 RETURNS TABLE(booking_request_id uuid, hold_expires_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
      select srr.resource_kind, srr.skill, case when srr.resource_kind='other'::public.resource_kind and srr.skill is null and exists (select 1 from public.resources shared where shared.kind=srr.resource_kind and shared.name='GTECH shoot slot' and shared.is_active) then max(srr.quantity) else sum(srr.quantity * ps.quantity) end::integer as quantity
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
$function$
;
CREATE OR REPLACE FUNCTION public.preview_booking_slots(p_items jsonb, p_date date, p_duration_minutes integer, p_slot_interval_minutes integer DEFAULT 30, p_open_time time without time zone DEFAULT '08:00:00'::time without time zone, p_close_time time without time zone DEFAULT '20:00:00'::time without time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_item record;
  v_req record;
  v_slot_time time;
  v_slot_start timestamptz;
  v_slot_end timestamptz;
  v_alloc_start timestamptz;
  v_alloc_end timestamptz;
  v_buffer_before integer := 0;
  v_buffer_after integer := 0;
  v_resource_id uuid;
  v_i integer;
  v_selected jsonb;
  v_available boolean;
  v_slots jsonb := '[]'::jsonb;
  v_checked integer := 0;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > 10
     or p_date is null or p_duration_minutes is null
     or p_duration_minutes < 15 or p_duration_minutes > 1440
     or p_slot_interval_minutes not between 15 and 120
     or p_close_time <= p_open_time then
    raise exception 'Invalid availability request.' using errcode = '22023';
  end if;

  for v_item in
    select item->>'serviceId' as service_id, (item->>'quantity')::integer as quantity
    from jsonb_array_elements(p_items) as entry(item)
  loop
    if v_item.service_id is null or v_item.quantity not between 1 and 100
       or not exists (
         select 1 from public.services s
         where s.id = v_item.service_id::uuid and s.is_published
       ) then
      raise exception 'A selected service is unavailable.' using errcode = '22023';
    end if;
    select greatest(v_buffer_before, s.setup_buffer_minutes),
           greatest(v_buffer_after, s.teardown_buffer_minutes)
      into v_buffer_before, v_buffer_after
    from public.services s where s.id = v_item.service_id::uuid;
  end loop;

  if exists (
    select 1
    from jsonb_array_elements(p_items) as entry(item)
    where not exists (
      select 1 from public.service_resource_requirements srr
      where srr.service_id = (entry.item->>'serviceId')::uuid and srr.is_required
    )
  ) then
    return jsonb_build_object(
      'available', false,
      'reason', 'GTECH is still configuring the staff and equipment requirements for one or more services.',
      'slots', '[]'::jsonb
    );
  end if;

  v_slot_time := p_open_time;
  while v_slot_time + make_interval(mins => p_duration_minutes) <= p_close_time loop
    v_slot_start := (p_date + v_slot_time) at time zone 'Africa/Lagos';
    v_slot_end := v_slot_start + make_interval(mins => p_duration_minutes);
    v_alloc_start := v_slot_start - make_interval(mins => v_buffer_before);
    v_alloc_end := v_slot_end + make_interval(mins => v_buffer_after);
    v_selected := '[]'::jsonb;
    v_available := v_slot_start >= now() + interval '10 minutes';
    v_checked := v_checked + 1;

    if v_available then
      for v_req in
        select srr.resource_kind, srr.skill,
               case when srr.resource_kind='other'::public.resource_kind and srr.skill is null and exists (select 1 from public.resources shared where shared.kind=srr.resource_kind and shared.name='GTECH shoot slot' and shared.is_active) then max(srr.quantity) else sum(srr.quantity * (entry.item->>'quantity')::integer) end::integer as quantity
        from jsonb_array_elements(p_items) as entry(item)
        join public.service_resource_requirements srr
          on srr.service_id = (entry.item->>'serviceId')::uuid and srr.is_required
        group by srr.resource_kind, srr.skill
      loop
        for v_i in 1..v_req.quantity loop
          v_resource_id := null;
          select r.id into v_resource_id
          from public.resources r
          where r.is_active and r.kind = v_req.resource_kind
            and (v_req.skill is null or exists (
              select 1 from public.resource_skills rs
              where rs.resource_id = r.id and lower(rs.skill) = lower(v_req.skill)
            ))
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
              (r.kind <> 'staff' and not exists (
                select 1 from public.resource_weekly_availability wa where wa.resource_id = r.id
              ))
              or exists (
                select 1 from public.resource_weekly_availability wa
                where wa.resource_id = r.id
                  and wa.day_of_week = extract(dow from (v_slot_start at time zone wa.timezone))::smallint
                  and (wa.valid_from is null or wa.valid_from <= (v_slot_start at time zone wa.timezone)::date)
                  and (wa.valid_until is null or wa.valid_until >= (v_slot_end at time zone wa.timezone)::date)
                  and wa.starts_at <= (v_slot_start at time zone wa.timezone)::time
                  and wa.ends_at >= (v_slot_end at time zone wa.timezone)::time
              )
            )
            and not exists (
              select 1 from jsonb_array_elements(v_selected) as selected(item)
              where item->>'resource_id' = r.id::text
                and tstzrange(
                  (item->>'starts_at')::timestamptz,
                  (item->>'ends_at')::timestamptz, '[)'
                ) && tstzrange(v_alloc_start, v_alloc_end, '[)')
            )
          order by (
            select count(*) from public.resource_allocations used
            where used.resource_id = r.id and used.released_at is null and used.ends_at > now()
          ), r.name
          limit 1;

          if v_resource_id is null then
            v_available := false;
            exit;
          end if;
          v_selected := v_selected || jsonb_build_array(jsonb_build_object(
            'resource_id', v_resource_id,
            'starts_at', v_alloc_start,
            'ends_at', v_alloc_end
          ));
        end loop;
        exit when not v_available;
      end loop;
    end if;

    if v_available then
      v_slots := v_slots || jsonb_build_array(to_char(v_slot_time, 'HH24:MI'));
    end if;
    v_slot_time := v_slot_time + make_interval(mins => p_slot_interval_minutes);
  end loop;

  return jsonb_build_object(
    'date', p_date,
    'timezone', 'Africa/Lagos',
    'duration_minutes', p_duration_minutes,
    'checked_at', now(),
    'checked_slots', v_checked,
    'available', jsonb_array_length(v_slots) > 0,
    'slots', v_slots,
    'reason', case when jsonb_array_length(v_slots) > 0 then null
      else 'No matching staff and equipment are available for the requested date and duration. You can still submit your preferred time for manual review.' end
  );
end;
$function$
;
commit;
