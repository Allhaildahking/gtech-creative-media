-- Booking RPC hardening: every hold is tied to its exact issued invoice.
alter table public.booking_requests
  add column if not exists invoice_id uuid references public.invoices(id) on delete set null;

drop function if exists public.create_booking_hold(uuid, uuid, uuid[]);

create or replace function public.create_booking_hold(
  p_client_id uuid,
  p_project_id uuid,
  p_resource_ids uuid[],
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
  v_expiry timestamptz := now() + interval '15 minutes';
  v_segment record;
  v_resource uuid;
  v_count integer;
begin
  if p_client_id is null or p_project_id is null then
    raise exception 'Client and project are required.' using errcode = '22004';
  end if;
  if p_deposit_required_ngn is null or p_deposit_required_ngn <= 0 then
    raise exception 'A positive approved deposit amount is required.' using errcode = '22023';
  end if;
  if coalesce(array_length(p_resource_ids, 1), 0) = 0 then
    raise exception 'At least one required staff/equipment resource must be assigned.' using errcode = '22023';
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

  if exists (
    select 1 from unnest(p_resource_ids) rid
    left join public.resources r on r.id = rid and r.is_active
    where r.id is null
  ) then
    raise exception 'One or more selected resources are unavailable.' using errcode = '22023';
  end if;

  if (select count(distinct rid) from unnest(p_resource_ids) rid)
     <> coalesce(array_length(p_resource_ids, 1), 0) then
    raise exception 'Duplicate resource assignments are not allowed.' using errcode = '22023';
  end if;

  insert into public.booking_requests(id, project_id, invoice_id, status, deposit_due_at, deposit_required_ngn)
  values(v_booking_id, p_project_id, p_invoice_id, 'slot_held', v_expiry, p_deposit_required_ngn);

  insert into public.booking_holds(booking_request_id, expires_at)
  values(v_booking_id, v_expiry);

  for v_segment in
    select es.* from public.event_segments es where es.project_id = p_project_id
  loop
    foreach v_resource in array p_resource_ids loop
      insert into public.resource_allocations(
        resource_id, event_segment_id, booking_request_id, allocation_kind,
        starts_at, ends_at
      ) values (
        v_resource, v_segment.id, v_booking_id, 'hold',
        v_segment.starts_at - make_interval(mins => v_segment.buffer_before_minutes),
        v_segment.ends_at + make_interval(mins => v_segment.buffer_after_minutes)
      );
    end loop;
  end loop;

  return query select v_booking_id, v_expiry;
exception
  when exclusion_violation then
    raise exception 'One or more required resources have just been booked. Refresh availability and try another time.'
      using errcode = '23P01';
end;
$$;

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
      and h.released_at is null and h.expires_at > now()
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
begin
  select pt.amount_ngn, pt.status into v_payment_amount, v_payment_status
  from public.payment_transactions pt where pt.id = new.payment_id for update;
  if v_payment_amount is null or v_payment_status <> 'succeeded' then
    raise exception 'Only successful verified payments can be allocated.';
  end if;

  select i.total_ngn into v_invoice_total
  from public.invoices i where i.id = new.invoice_id for update;
  if v_invoice_total is null then raise exception 'Invoice not found.'; end if;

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

create trigger payment_allocation_guard
  before insert or update on public.payment_allocations
  for each row execute procedure public.guard_payment_allocation();

revoke all on function public.create_booking_hold(uuid, uuid, uuid[], uuid, numeric) from public, anon, authenticated;
revoke all on function public.confirm_booking_after_deposit(uuid, uuid) from public, anon, authenticated;
grant execute on function public.create_booking_hold(uuid, uuid, uuid[], uuid, numeric) to service_role;
grant execute on function public.confirm_booking_after_deposit(uuid, uuid) to service_role;

-- Idempotent provider event keys prevent duplicate webhook delivery from double-crediting.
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
revoke all on function public.record_payment_webhook(text, text, text, boolean, jsonb) from public, anon, authenticated;
grant execute on function public.record_payment_webhook(text, text, text, boolean, jsonb) to service_role;
