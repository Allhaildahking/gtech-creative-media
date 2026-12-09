-- Guest enquiries are separate from authenticated client projects until management converts them.
create table public.enquiries (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  full_name text not null,
  email text not null,
  phone text not null,
  service_interest text not null,
  message text not null,
  preferred_date date,
  status text not null default 'new' check (status in ('new','contacted','quoted','converted','closed','spam')),
  source text not null default 'website',
  marketing_opt_in boolean not null default false,
  converted_project_id uuid references public.projects(id) on delete set null,
  assigned_to uuid references public.profiles(id) on delete set null,
  internal_notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index enquiries_status_created_idx on public.enquiries(status, created_at desc);
create index enquiries_email_idx on public.enquiries(lower(email));

alter table public.enquiries enable row level security;
create policy "management_reads_enquiries" on public.enquiries
  for select to authenticated using (public.is_management_user());

create trigger enquiries_set_updated_at
  before update on public.enquiries
  for each row execute procedure public.set_updated_at();

revoke all on public.enquiries from anon, authenticated;
grant insert on public.enquiries to service_role;
grant select, insert, update on public.enquiries to service_role;
