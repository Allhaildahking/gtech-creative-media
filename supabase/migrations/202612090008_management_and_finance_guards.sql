-- Management catalogue reads and controlled service price history.
create policy "management_reads_service_categories" on public.service_categories
  for select to authenticated using (public.is_management_user());
create policy "management_reads_services" on public.services
  for select to authenticated using (public.is_management_user());
create policy "management_reads_packages" on public.service_packages
  for select to authenticated using (public.is_management_user());
create policy "management_reads_addons" on public.service_addons
  for select to authenticated using (public.is_management_user());

create table public.service_price_history (
  id bigint generated always as identity primary key,
  service_id uuid references public.services(id) on delete set null,
  package_id uuid references public.service_packages(id) on delete set null,
  old_price_ngn numeric(12,2),
  new_price_ngn numeric(12,2) not null check (new_price_ngn >= 0),
  changed_by uuid references public.profiles(id) on delete set null,
  reason text,
  changed_at timestamptz not null default now(),
  check (service_id is not null or package_id is not null)
);
alter table public.service_price_history enable row level security;
create policy "management_reads_price_history" on public.service_price_history
  for select to authenticated using (public.is_management_user());

create or replace function public.sync_staff_profile_resource_skills()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.resource_id is not null and old.resource_id is distinct from new.resource_id then
    delete from public.resource_skills where resource_id = old.resource_id;
  end if;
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
