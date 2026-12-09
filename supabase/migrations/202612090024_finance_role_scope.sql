-- Restrict broad management reads to director/manager roles.
-- Finance users receive only the financial records and payment evidence required for their work.
create or replace function public.is_management_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.role in ('manager','admin')
  );
$$;

create or replace function public.is_finance_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.role in ('finance','manager','admin')
  );
$$;

revoke all on function public.is_finance_user() from public, anon;
grant execute on function public.is_finance_user() to authenticated;

create policy "finance_reads_invoices"
  on public.invoices for select to authenticated
  using (public.is_finance_user());

create policy "finance_reads_payment_transactions"
  on public.payment_transactions for select to authenticated
  using (public.is_finance_user());

create policy "finance_reads_payment_allocations"
  on public.payment_allocations for select to authenticated
  using (public.is_finance_user());

create policy "finance_reads_refund_records"
  on public.refund_records for select to authenticated
  using (public.is_finance_user());

create policy "finance_reads_payment_receipts"
  on public.payment_receipts for select to authenticated
  using (public.is_finance_user());

create policy "finance_reads_business_expenses"
  on public.business_expenses for select to authenticated
  using (public.is_finance_user());

create policy "finance_reads_payment_proof_objects"
  on storage.objects for select to authenticated
  using (bucket_id = 'payment-proofs' and public.is_finance_user());
