-- Server-side business operations ported from the Supabase function layer.
-- These functions intentionally do not rely on auth.uid(), Supabase roles or PostgREST.
-- Callers must authenticate with Neon Auth and authorize actor/ownership before invocation.
create or replace function public.confirm_booking_after_deposit(
  p_booking_request_id uuid,
  p_approved_by uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project_id uuid;
  v_invoice_id uuid;
  v_required numeric(12,2);
  v_paid numeric(12,2);
  v_status public.booking_status;
begin
  select b.project_id, b.invoice_id, b.deposit_required_ngn, b.status
    into v_project_id, v_invoice_id, v_required, v_status
  from public.booking_requests b
  where b.id = p_booking_request_id
  for update;

  if v_project_id is null then raise exception 'Booking request not found.'; end if;
  if v_status <> 'deposit_verified_pending_approval' then
    raise exception 'Booking must have a fully verified deposit and await management approval.';
  end if;

  if not exists (
    select 1 from public.booking_holds h
    where h.booking_request_id = p_booking_request_id
      and h.released_at is null
  ) then
    raise exception 'The 15-minute resource hold has expired. Recheck availability before approving.';
  end if;

  if not exists (
    select 1 from public.resource_allocations ra
    where ra.booking_request_id = p_booking_request_id and ra.released_at is null
  ) then
    raise exception 'The booking has no active resource allocation.';
  end if;

  select coalesce(sum(pa.amount_ngn),0) into v_paid
  from public.payment_allocations pa
  join public.payment_transactions pt on pt.id = pa.payment_id
  where pa.invoice_id = v_invoice_id
    and pt.project_id = v_project_id
    and pt.status = 'succeeded';

  if v_required <= 0 or v_paid < v_required then
    raise exception 'Verified deposit has not been received in full.';
  end if;

  update public.booking_requests
    set status = 'confirmed', approved_by = p_approved_by,
        approved_at = now(), updated_at = now()
  where id = p_booking_request_id;

  update public.projects set status='booked',updated_at=now()
  where id=v_project_id and status in ('enquiry','quoted');

  update public.resource_allocations
    set allocation_kind = 'booking'
  where booking_request_id = p_booking_request_id and released_at is null;

  update public.booking_holds
    set released_at = now()
  where booking_request_id = p_booking_request_id and released_at is null;

  insert into public.booking_events(booking_request_id, from_status, to_status, actor_id, reason)
  values(p_booking_request_id, v_status, 'confirmed', p_approved_by, 'Deposit verified and approved by management.');

  return true;
end;
$$;

create or replace function public.record_payment_webhook(
  p_provider text,
  p_event_id text,
  p_event_type text,
  p_signature_verified boolean,
  p_payload jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not p_signature_verified then
    raise exception 'Webhook signature verification failed.' using errcode = '42501';
  end if;
  insert into public.payment_webhook_events(provider, provider_event_id, event_type, signature_verified, payload)
  values(p_provider, p_event_id, p_event_type, true, coalesce(p_payload, '{}'::jsonb))
  on conflict(provider, provider_event_id) do update
    set provider_event_id = excluded.provider_event_id
  returning id into v_id;
  return v_id;
end;
$$;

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
  if p_client_id is null or p_project_id is null then
    raise exception 'Client and project are required.' using errcode = '22004';
  end if;
  if p_deposit_required_ngn is null or p_deposit_required_ngn <= 0 then
    raise exception 'A positive approved deposit amount is required.' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_project_id::text, 0));

  if not exists (
    select 1 from public.projects p
    where p.id = p_project_id and p.client_id = p_client_id
  ) then
    raise exception 'Project does not belong to this client.' using errcode = '42501';
  end if;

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

create or replace function public.sync_staff_skill_to_resource()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_resource_id uuid;
begin
  select sp.resource_id into v_resource_id
  from public.staff_profiles sp
  where sp.user_id = coalesce(new.staff_user_id, old.staff_user_id);

  if v_resource_id is not null then
    if tg_op = 'DELETE' or (tg_op = 'UPDATE' and old.skill is distinct from new.skill) then
      delete from public.resource_skills
      where resource_id = v_resource_id and skill = old.skill;
    end if;
    if tg_op <> 'DELETE' then
      insert into public.resource_skills(resource_id,skill)
      values(v_resource_id,new.skill)
      on conflict(resource_id,skill) do nothing;
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

create or replace function public.sync_staff_profile_resource_skills()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.resource_id is not null then
    insert into public.resource_skills(resource_id,skill)
    select new.resource_id, ss.skill
    from public.staff_skills ss
    where ss.staff_user_id = new.user_id
    on conflict(resource_id,skill) do nothing;
  end if;
  return new;
end;
$$;

create or replace function public.sync_approved_staff_leave()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_resource_id uuid;
begin
  select sp.resource_id into v_resource_id
  from public.staff_profiles sp where sp.user_id = new.staff_user_id;

  if new.status = 'approved' and v_resource_id is not null then
    insert into public.resource_availability_exceptions(
      resource_id, starts_at, ends_at, exception_type, reason, created_by, source_leave_request_id
    ) values (
      v_resource_id, new.starts_at, new.ends_at, 'unavailable',
      coalesce(new.reason,'Approved staff leave'), new.reviewed_by, new.id
    )
    on conflict(source_leave_request_id) do update
      set starts_at = excluded.starts_at,
          ends_at = excluded.ends_at,
          reason = excluded.reason,
          created_by = excluded.created_by;
  else
    delete from public.resource_availability_exceptions
    where source_leave_request_id = new.id;
  end if;
  return new;
end;
$$;

create or replace function public.guard_payment_allocation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment_amount numeric(12,2);
  v_invoice_total numeric(12,2);
  v_payment_used numeric(12,2);
  v_invoice_used numeric(12,2);
  v_payment_status text;
  v_payment_project uuid;
  v_invoice_project uuid;
begin
  select pt.amount_ngn, pt.status, pt.project_id
    into v_payment_amount, v_payment_status, v_payment_project
  from public.payment_transactions pt where pt.id = new.payment_id for update;
  if v_payment_amount is null or v_payment_status <> 'succeeded' then
    raise exception 'Only successful verified payments can be allocated.';
  end if;

  select i.total_ngn, i.project_id into v_invoice_total, v_invoice_project
  from public.invoices i where i.id = new.invoice_id for update;
  if v_invoice_total is null then raise exception 'Invoice not found.'; end if;
  if v_payment_project <> v_invoice_project then
    raise exception 'Payment and invoice must belong to the same project.';
  end if;

  select coalesce(sum(pa.amount_ngn),0) into v_payment_used
  from public.payment_allocations pa
  where pa.payment_id = new.payment_id and (tg_op = 'INSERT' or pa.id <> new.id);

  select coalesce(sum(pa.amount_ngn),0) into v_invoice_used
  from public.payment_allocations pa
  where pa.invoice_id = new.invoice_id and (tg_op = 'INSERT' or pa.id <> new.id);

  if v_payment_used + new.amount_ngn > v_payment_amount then
    raise exception 'Payment allocation exceeds the verified payment amount.';
  end if;
  if v_invoice_used + new.amount_ngn > v_invoice_total then
    raise exception 'Payment allocation exceeds the invoice balance.';
  end if;
  return new;
end;
$$;

create or replace function public.record_manual_payment(
  p_actor_id uuid,
  p_invoice_id uuid,
  p_amount_ngn numeric,
  p_provider text,
  p_provider_reference text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invoice public.invoices%rowtype;
  v_paid numeric(12,2);
  v_payment_id uuid := gen_random_uuid();
  v_booking record;
begin
  if p_actor_id is null or p_invoice_id is null or p_amount_ngn is null or p_amount_ngn <= 0 then
    raise exception 'Actor, invoice and positive payment amount are required.';
  end if;
  if p_provider not in ('cash','bank_transfer') then
    raise exception 'Manual payment method is not supported.';
  end if;

  select * into v_invoice from public.invoices where id = p_invoice_id for update;
  if not found or v_invoice.status in ('draft','void') then
    raise exception 'Invoice is unavailable for payment.';
  end if;

  select coalesce(sum(pa.amount_ngn),0) into v_paid
  from public.payment_allocations pa
  join public.payment_transactions pt on pt.id = pa.payment_id
  where pa.invoice_id = p_invoice_id and pt.status = 'succeeded';

  if p_amount_ngn > v_invoice.total_ngn - v_paid then
    raise exception 'Payment exceeds the remaining invoice balance.';
  end if;

  insert into public.payment_transactions(
    id,project_id,invoice_id,provider,provider_reference,amount_ngn,status,is_manual,
    verified_by,verified_at,received_at
  ) values (
    v_payment_id,v_invoice.project_id,p_invoice_id,p_provider,p_provider_reference,p_amount_ngn,
    'succeeded',true,p_actor_id,now(),now()
  );

  insert into public.payment_allocations(payment_id,invoice_id,amount_ngn)
  values(v_payment_id,p_invoice_id,p_amount_ngn);

  update public.invoices set status =
    case when v_paid + p_amount_ngn >= v_invoice.total_ngn then 'paid' else 'part_paid' end
  where id = p_invoice_id;

  for v_booking in
    select b.id,b.status from public.booking_requests b
    where b.invoice_id = p_invoice_id
      and b.status in ('slot_held','deposit_pending')
      and v_paid + p_amount_ngn >= b.deposit_required_ngn
      and exists(select 1 from public.booking_holds h where h.booking_request_id = b.id and h.released_at is null and h.expires_at > now())
    for update
  loop
    update public.booking_requests set status='deposit_verified_pending_approval',updated_at=now() where id=v_booking.id;
    insert into public.booking_events(booking_request_id,from_status,to_status,actor_id,reason)
    values(v_booking.id,v_booking.status,'deposit_verified_pending_approval',p_actor_id,'Management recorded and verified payment.');
  end loop;

  insert into public.audit_log(actor_id,action,entity_type,entity_id,after_data)
  values(p_actor_id,'payment.manual_recorded','payment',v_payment_id,
    jsonb_build_object('invoice_id',p_invoice_id,'amount_ngn',p_amount_ngn,'provider',p_provider));

  return v_payment_id;
end;
$$;

create or replace function public.verify_pending_payment(
  p_actor_id uuid,
  p_payment_id uuid,
  p_approved boolean
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.payment_transactions%rowtype;
  v_invoice public.invoices%rowtype;
  v_paid numeric(12,2);
  v_booking record;
begin
  select * into v_payment from public.payment_transactions where id = p_payment_id;
  if not found or v_payment.status <> 'pending' or v_payment.invoice_id is null then
    raise exception 'Only pending invoice payments can be verified.';
  end if;

  select * into v_invoice from public.invoices where id = v_payment.invoice_id for update;
  select * into v_payment from public.payment_transactions where id = p_payment_id for update;
  if v_payment.status <> 'pending' then raise exception 'Payment has already been processed.'; end if;

  if not p_approved then
    update public.payment_transactions
      set status = 'failed', verified_by = p_actor_id, verified_at = now()
    where id = p_payment_id;
    insert into public.audit_log(actor_id,action,entity_type,entity_id,after_data)
    values(p_actor_id,'payment.rejected','payment',p_payment_id,jsonb_build_object('status','failed'));
    return true;
  end if;

  select coalesce(sum(pa.amount_ngn),0) into v_paid
  from public.payment_allocations pa
  join public.payment_transactions pt on pt.id = pa.payment_id
  where pa.invoice_id = v_invoice.id and pt.status = 'succeeded';

  if v_paid + v_payment.amount_ngn > v_invoice.total_ngn then
    raise exception 'Invoice balance changed. Finance must reconcile this transfer manually.';
  end if;

  update public.payment_transactions
    set status = 'succeeded', verified_by = p_actor_id, verified_at = now(), received_at = now()
  where id = p_payment_id;

  insert into public.payment_allocations(payment_id,invoice_id,amount_ngn)
  values(p_payment_id,v_invoice.id,v_payment.amount_ngn);

  update public.invoices set status =
    case when v_paid + v_payment.amount_ngn >= v_invoice.total_ngn then 'paid' else 'part_paid' end
  where id = v_invoice.id;

  for v_booking in
    select b.id,b.status from public.booking_requests b
    where b.invoice_id = v_invoice.id
      and b.status in ('slot_held','deposit_pending')
      and v_paid + v_payment.amount_ngn >= b.deposit_required_ngn
      and exists(select 1 from public.booking_holds h where h.booking_request_id = b.id and h.released_at is null and h.expires_at > now())
    for update
  loop
    update public.booking_requests set status='deposit_verified_pending_approval',updated_at=now() where id=v_booking.id;
    insert into public.booking_events(booking_request_id,from_status,to_status,actor_id,reason)
    values(v_booking.id,v_booking.status,'deposit_verified_pending_approval',p_actor_id,'Bank transfer verified by management.');
  end loop;

  insert into public.audit_log(actor_id,action,entity_type,entity_id,after_data)
  values(p_actor_id,'payment.verified','payment',p_payment_id,jsonb_build_object('status','succeeded'));
  return true;
end;
$$;

create or replace function public.reject_booking_request(
  p_booking_request_id uuid,
  p_actor_id uuid,
  p_reason text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.booking_status;
begin
  select status into v_status
  from public.booking_requests
  where id = p_booking_request_id
  for update;
  if not found then raise exception 'Booking request not found.'; end if;
  if v_status in ('confirmed','in_progress','completed','cancelled','rejected') then
    raise exception 'This booking can no longer be rejected from its current state.';
  end if;

  update public.booking_requests
    set status = 'rejected', rejection_reason = left(coalesce(p_reason,'Not approved'),1000), updated_at = now()
  where id = p_booking_request_id;

  update public.resource_allocations
    set released_at = now()
  where booking_request_id = p_booking_request_id and released_at is null;

  update public.booking_holds
    set released_at = now()
  where booking_request_id = p_booking_request_id and released_at is null;

  insert into public.booking_events(booking_request_id,from_status,to_status,actor_id,reason)
  values(p_booking_request_id,v_status,'rejected',p_actor_id,left(coalesce(p_reason,'Not approved'),1000));

  insert into public.audit_log(actor_id,action,entity_type,entity_id,before_data,after_data)
  values(p_actor_id,'booking.rejected','booking_request',p_booking_request_id,
    jsonb_build_object('status',v_status),jsonb_build_object('status','rejected','reason',p_reason));
  return true;
end;
$$;

create or replace function public.claim_notification_outbox(p_limit integer default 50)
returns table(id uuid,recipient_user_id uuid,recipient_email text,channel text,template_key text,payload jsonb,attempts integer)
language plpgsql
security definer
set search_path = ''
as $$
begin
  return query
  with candidates as (
    select n.id
    from public.notification_outbox n
    where n.status in ('pending','failed') and n.next_attempt_at <= now()
    order by n.next_attempt_at,n.created_at
    for update skip locked
    limit greatest(1,least(p_limit,100))
  )
  update public.notification_outbox n
    set status='processing',attempts=n.attempts+1
  where n.id in (select candidates.id from candidates)
  returning n.id,n.recipient_user_id,n.recipient_email,n.channel,n.template_key,n.payload,n.attempts;
end;
$$;

create or replace function public.finish_notification_outbox(
  p_id uuid,
  p_status text,
  p_error text default null,
  p_retry_at timestamptz default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_status not in ('sent','failed','cancelled') then
    raise exception 'Invalid notification completion status.';
  end if;
  update public.notification_outbox
  set status=p_status,
      last_error=left(p_error,2000),
      sent_at=case when p_status='sent' then now() else sent_at end,
      next_attempt_at=coalesce(p_retry_at,next_attempt_at)
  where id=p_id and status='processing';
  return found;
end;
$$;

create or replace function public.resolve_client_change_request(
  p_request_id uuid,
  p_actor_id uuid,
  p_approved boolean,
  p_review_note text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request public.client_change_requests%rowtype;
  v_booking record;
begin
  select * into v_request from public.client_change_requests where id=p_request_id for update;
  if not found or v_request.status <> 'pending' then
    raise exception 'Change request not found or already reviewed.';
  end if;

  update public.client_change_requests
    set status=case when p_approved then 'approved' else 'rejected' end,
        reviewed_by=p_actor_id,reviewed_at=now(),review_note=left(coalesce(p_review_note,''),2000)
  where id=p_request_id;

  if p_approved and v_request.request_type='cancellation' then
    update public.projects set status='cancelled',updated_at=now() where id=v_request.project_id;
    for v_booking in
      select id,status from public.booking_requests
      where project_id=v_request.project_id and status not in ('completed','cancelled','rejected','expired')
      for update
    loop
      update public.booking_requests set status='cancelled',updated_at=now() where id=v_booking.id;
      update public.resource_allocations set released_at=now()
        where booking_request_id=v_booking.id and released_at is null;
      update public.booking_holds set released_at=now()
        where booking_request_id=v_booking.id and released_at is null;
      insert into public.booking_events(booking_request_id,from_status,to_status,actor_id,reason)
      values(v_booking.id,v_booking.status,'cancelled',p_actor_id,'Client cancellation approved by management.');
    end loop;
  end if;

  insert into public.audit_log(actor_id,action,entity_type,entity_id,after_data)
  values(p_actor_id,'client.change_request_reviewed','client_change_request',p_request_id,
    jsonb_build_object('approved',p_approved,'note',p_review_note));
  return true;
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
    values(v_booking.booking_request_id,v_booking.status,'expired','The 15-minute deposit hold expired before the required deposit was verified.');

    if v_booking.client_email is not null then
      insert into public.notification_outbox(recipient_email,template_key,payload)
      values(v_booking.client_email,'booking_hold_expired',
        jsonb_build_object('title','Your GTECH booking hold expired','message','The 15-minute hold for project '||v_booking.project_ref||' expired before the required deposit was verified. Contact GTECH to recheck availability.'));
    end if;

    v_count:=v_count+1;
  end loop;
  return v_count;
end;
$$;

create or replace function public.issue_payment_receipt()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project public.projects%rowtype;
  v_invoice public.invoices%rowtype;
  v_client_name text;
begin
  if new.status <> 'succeeded' then return new; end if;
  if tg_op='UPDATE' and old.status='succeeded' then return new; end if;

  select * into v_project from public.projects where id=new.project_id;
  if new.invoice_id is not null then
    select * into v_invoice from public.invoices where id=new.invoice_id;
  end if;
  select p.full_name into v_client_name from public.profiles p where p.id=v_project.client_id;

  insert into public.payment_receipts(
    payment_id,project_id,invoice_id,receipt_number,amount_ngn,details_snapshot
  ) values (
    new.id,new.project_id,new.invoice_id,'RCP-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,10)),
    new.amount_ngn,
    jsonb_build_object(
      'business_name','GTECH Creative Media',
      'client_name',coalesce(v_client_name,v_project.client_email),
      'project_ref',v_project.project_ref,
      'project_title',v_project.title,
      'invoice_number',v_invoice.invoice_number,
      'payment_method',new.provider,
      'payment_reference',new.provider_reference,
      'received_at',coalesce(new.received_at,now())
    )
  )
  on conflict(payment_id) do nothing;
  return new;
end;
$$;

create or replace function public.unpublish_portfolio_on_consent_withdrawal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.granted = true and (new.granted = false or new.withdrawn_at is not null) then
    update public.portfolio_items
      set is_published = false, updated_at = now()
    where consent_id = old.id and is_published = true;
  end if;
  return new;
end;
$$;

create or replace function public.preview_booking_availability(
  p_client_id uuid,
  p_project_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_segment record;
  v_req record;
  v_resource_id uuid;
  v_i integer;
  v_selected jsonb := '[]'::jsonb;
  v_alloc_start timestamptz;
  v_alloc_end timestamptz;
begin
  if p_client_id is null or p_project_id is null or not exists (
    select 1 from public.projects p where p.id=p_project_id and p.client_id=p_client_id
  ) then
    raise exception 'Project does not belong to this client.' using errcode = '42501';
  end if;

  if not exists(select 1 from public.event_segments es where es.project_id=p_project_id) then
    return jsonb_build_object('available',false,'reason','An event schedule is required before availability can be checked.');
  end if;
  if not exists(select 1 from public.project_services ps where ps.project_id=p_project_id) then
    return jsonb_build_object('available',false,'reason','At least one service is required before availability can be checked.');
  end if;
  if exists (
    select 1 from public.project_services ps
    where ps.project_id=p_project_id
      and not exists (
        select 1 from public.service_resource_requirements srr
        where srr.service_id=ps.service_id and srr.is_required
      )
  ) then
    return jsonb_build_object('available',false,'reason','GTECH is still configuring the staff and equipment requirements for this service.');
  end if;

  for v_segment in
    select es.* from public.event_segments es where es.project_id=p_project_id order by es.starts_at
  loop
    v_alloc_start := v_segment.starts_at - make_interval(mins => v_segment.buffer_before_minutes);
    v_alloc_end := v_segment.ends_at + make_interval(mins => v_segment.buffer_after_minutes);

    for v_req in
      select srr.resource_kind,srr.skill,sum(srr.quantity*ps.quantity)::integer as quantity
      from public.project_services ps
      join public.service_resource_requirements srr on srr.service_id=ps.service_id and srr.is_required
      where ps.project_id=p_project_id
      group by srr.resource_kind,srr.skill
    loop
      for v_i in 1..v_req.quantity loop
        v_resource_id := null;
        select r.id into v_resource_id
        from public.resources r
        where r.is_active and r.kind=v_req.resource_kind
          and (v_req.skill is null or exists (
            select 1 from public.resource_skills rs
            where rs.resource_id=r.id and lower(rs.skill)=lower(v_req.skill)
          ))
          and not exists (
            select 1 from public.resource_allocations ra
            where ra.resource_id=r.id and ra.released_at is null
              and tstzrange(ra.starts_at,ra.ends_at,'[)') && tstzrange(v_alloc_start,v_alloc_end,'[)')
          )
          and not exists (
            select 1 from public.resource_availability_exceptions ex
            where ex.resource_id=r.id and ex.exception_type='unavailable'
              and tstzrange(ex.starts_at,ex.ends_at,'[)') && tstzrange(v_alloc_start,v_alloc_end,'[)')
          )
          and (
            (r.kind<>'staff' and not exists(select 1 from public.resource_weekly_availability wa where wa.resource_id=r.id))
            or exists (
              select 1 from public.resource_weekly_availability wa
              where wa.resource_id=r.id
                and wa.day_of_week=extract(dow from (v_segment.starts_at at time zone wa.timezone))::smallint
                and (wa.valid_from is null or wa.valid_from <= (v_segment.starts_at at time zone wa.timezone)::date)
                and (wa.valid_until is null or wa.valid_until >= (v_segment.ends_at at time zone wa.timezone)::date)
                and wa.starts_at <= (v_segment.starts_at at time zone wa.timezone)::time
                and wa.ends_at >= (v_segment.ends_at at time zone wa.timezone)::time
            )
          )
          and not exists (
            select 1 from jsonb_array_elements(v_selected) as selected(item)
            where item->>'resource_id'=r.id::text
              and tstzrange((item->>'starts_at')::timestamptz,(item->>'ends_at')::timestamptz,'[)')
                  && tstzrange(v_alloc_start,v_alloc_end,'[)')
          )
        order by (
          select count(*) from public.resource_allocations used
          where used.resource_id=r.id and used.released_at is null and used.ends_at>now()
        ),r.name
        limit 1;

        if v_resource_id is null then
          return jsonb_build_object(
            'available',false,
            'reason','A required resource is unavailable for one or more requested time windows.',
            'resource_kind',v_req.resource_kind,
            'skill',v_req.skill,
            'event_segment',v_segment.label
          );
        end if;

        v_selected := v_selected || jsonb_build_array(jsonb_build_object(
          'resource_id',v_resource_id,'starts_at',v_alloc_start,'ends_at',v_alloc_end
        ));
      end loop;
    end loop;
  end loop;

  return jsonb_build_object(
    'available',true,
    'checked_at',now(),
    'message','The requested windows currently appear to have the required resources. Final availability is rechecked atomically when the client accepts the quote.'
  );
end;
$$;

create or replace function public.sync_approved_staff_leave_allocation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_resource_id uuid;
begin
  select sp.resource_id into v_resource_id
  from public.staff_profiles sp
  where sp.user_id = new.staff_user_id;

  if new.status = 'approved' and v_resource_id is null then
    raise exception 'Staff scheduling resource is not configured.' using errcode = '22023';
  end if;

  if new.status = 'approved' and v_resource_id is not null then
    insert into public.resource_allocations(
      resource_id,allocation_kind,starts_at,ends_at,label,staff_leave_request_id
    ) values (
      v_resource_id,'manual_block',new.starts_at,new.ends_at,
      'Approved staff leave' || case when coalesce(new.reason,'')='' then '' else ': ' || new.reason end,
      new.id
    )
    on conflict (staff_leave_request_id) do update
      set resource_id=excluded.resource_id,
          starts_at=excluded.starts_at,
          ends_at=excluded.ends_at,
          label=excluded.label,
          released_at=null;
  else
    update public.resource_allocations
      set released_at=coalesce(released_at,now())
    where staff_leave_request_id=new.id and released_at is null;
  end if;
  return new;
end;
$$;

create or replace function public.preview_booking_slots(
  p_items jsonb,
  p_date date,
  p_duration_minutes integer,
  p_slot_interval_minutes integer default 30,
  p_open_time time default '08:00',
  p_close_time time default '20:00'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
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
               sum(srr.quantity * (entry.item->>'quantity')::integer)::integer as quantity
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
$$;

-- Payment allocations can only consume verified payments and cannot over-allocate.
drop trigger if exists payment_allocation_guard on public.payment_allocations;
create trigger payment_allocation_guard
  before insert or update on public.payment_allocations
  for each row execute function public.guard_payment_allocation();

-- Create an immutable receipt record when a payment first becomes successful.
drop trigger if exists payment_receipt_on_success on public.payment_transactions;
create trigger payment_receipt_on_success
  after insert or update of status on public.payment_transactions
  for each row execute function public.issue_payment_receipt();

-- Keep staff/resource skill mappings and approved leave allocations synchronized.
create trigger payment_allocation_guard
  before insert or update on public.payment_allocations
  for each row execute procedure public.guard_payment_allocation();

create trigger staff_skill_resource_sync
  after insert or update or delete on public.staff_skills
  for each row execute procedure public.sync_staff_skill_to_resource();

create trigger staff_profile_resource_skill_sync
  after insert or update of resource_id on public.staff_profiles
  for each row execute procedure public.sync_staff_profile_resource_skills();

create trigger approved_staff_leave_resource_block
  after insert or update of status, starts_at, ends_at on public.staff_leave_requests
  for each row execute procedure public.sync_approved_staff_leave();

create trigger payment_receipt_on_success
  after insert or update of status on public.payment_transactions
  for each row execute procedure public.issue_payment_receipt();

create trigger media_consent_unpublishes_portfolio
  after update of granted, withdrawn_at on public.media_consents
  for each row execute procedure public.unpublish_portfolio_on_consent_withdrawal();

create trigger staff_leave_syncs_resource_block
  after insert or update of status,starts_at,ends_at on public.staff_leave_requests
  for each row execute procedure public.sync_approved_staff_leave_allocation();

-- Functions are not granted to public roles. The runtime connects as the app database role.
