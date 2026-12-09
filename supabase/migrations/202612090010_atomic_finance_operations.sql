-- Atomic finance operations. Each RPC performs payment state, invoice allocation,
-- booking deposit state and audit history in one PostgreSQL transaction.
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

  update public.booking_requests b
    set status = 'deposit_verified_pending_approval', updated_at = now()
  where b.invoice_id = p_invoice_id
    and b.status in ('slot_held','deposit_pending')
    and v_paid + p_amount_ngn >= b.deposit_required_ngn
    and exists(select 1 from public.booking_holds h where h.booking_request_id = b.id and h.released_at is null and h.expires_at > now());

  insert into public.booking_events(booking_request_id,from_status,to_status,actor_id,reason)
  select b.id,'deposit_pending','deposit_verified_pending_approval',p_actor_id,'Management recorded and verified payment.'
  from public.booking_requests b
  where b.invoice_id = p_invoice_id
    and b.status = 'deposit_verified_pending_approval'
    and not exists(
      select 1 from public.booking_events be
      where be.booking_request_id = b.id and be.to_status = 'deposit_verified_pending_approval'
    );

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
  v_new_status public.booking_status;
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

  for v_new_status in
    select b.status from public.booking_requests b
    where b.invoice_id = v_invoice.id
      and b.status in ('slot_held','deposit_pending')
      and v_paid + v_payment.amount_ngn >= b.deposit_required_ngn
      and exists(select 1 from public.booking_holds h where h.booking_request_id = b.id and h.released_at is null and h.expires_at > now())
  loop
    update public.booking_requests b
      set status = 'deposit_verified_pending_approval', updated_at = now()
    where b.invoice_id = v_invoice.id and b.status = v_new_status;

    insert into public.booking_events(booking_request_id,from_status,to_status,actor_id,reason)
    select b.id,v_new_status,'deposit_verified_pending_approval',p_actor_id,'Bank transfer verified by management.'
    from public.booking_requests b
    where b.invoice_id = v_invoice.id and b.status = 'deposit_verified_pending_approval'
      and not exists(select 1 from public.booking_events be where be.booking_request_id = b.id and be.to_status = 'deposit_verified_pending_approval');
  end loop;

  insert into public.audit_log(actor_id,action,entity_type,entity_id,after_data)
  values(p_actor_id,'payment.verified','payment',p_payment_id,jsonb_build_object('status','succeeded'));
  return true;
end;
$$;

revoke all on function public.record_manual_payment(uuid,uuid,numeric,text,text) from public,anon,authenticated;
revoke all on function public.verify_pending_payment(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.record_manual_payment(uuid,uuid,numeric,text,text) to service_role;
grant execute on function public.verify_pending_payment(uuid,uuid,boolean) to service_role;
