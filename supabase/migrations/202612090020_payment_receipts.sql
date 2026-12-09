-- Official receipt record is created transactionally whenever a payment becomes successful.
create table public.payment_receipts (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null unique references public.payment_transactions(id) on delete restrict,
  project_id uuid not null references public.projects(id) on delete restrict,
  invoice_id uuid references public.invoices(id) on delete set null,
  receipt_number text not null unique,
  amount_ngn numeric(12,2) not null check (amount_ngn > 0),
  currency char(3) not null default 'NGN' check (currency='NGN'),
  details_snapshot jsonb not null default '{}'::jsonb,
  issued_at timestamptz not null default now()
);
create index payment_receipts_project_idx on public.payment_receipts(project_id,issued_at desc);
alter table public.payment_receipts enable row level security;

create policy "management_reads_payment_receipts" on public.payment_receipts
  for select to authenticated using (public.is_management_user());
create policy "clients_read_own_payment_receipts" on public.payment_receipts
  for select to authenticated using (
    exists(
      select 1 from public.projects p
      where p.id=payment_receipts.project_id and p.client_id=(select auth.uid())
    )
  );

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

create trigger payment_receipt_on_success
  after insert or update of status on public.payment_transactions
  for each row execute procedure public.issue_payment_receipt();
