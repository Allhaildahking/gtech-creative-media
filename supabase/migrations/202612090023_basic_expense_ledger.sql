create table public.business_expenses (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects(id) on delete set null,
  category text not null check (category in ('travel','equipment_rental','supplies','production','software','marketing','transport','other')),
  vendor text,
  description text not null,
  amount_ngn numeric(12,2) not null check (amount_ngn > 0),
  incurred_at timestamptz not null default now(),
  recorded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index business_expenses_project_idx on public.business_expenses(project_id,incurred_at desc);
create index business_expenses_date_idx on public.business_expenses(incurred_at desc);
alter table public.business_expenses enable row level security;
create policy "management_reads_business_expenses" on public.business_expenses
  for select to authenticated using (public.is_management_user());
