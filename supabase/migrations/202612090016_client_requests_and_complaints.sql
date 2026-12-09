-- Client change requests and complaints, plus management visibility for private delivery records.
create policy "management_reads_project_deliveries" on public.project_deliveries
  for select to authenticated using (public.is_management_user());

create table public.client_change_requests (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  client_id uuid not null references public.profiles(id) on delete restrict,
  request_type text not null check (request_type in ('cancellation','reschedule')),
  requested_starts_at timestamptz,
  requested_ends_at timestamptz,
  reason text not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected','withdrawn')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now(),
  check (
    (request_type='cancellation' and requested_starts_at is null and requested_ends_at is null)
    or
    (request_type='reschedule' and requested_starts_at is not null and requested_ends_at is not null and requested_ends_at>requested_starts_at)
  )
);
create index client_change_requests_status_idx on public.client_change_requests(status,created_at desc);
alter table public.client_change_requests enable row level security;
create policy "clients_read_own_change_requests" on public.client_change_requests
  for select to authenticated using (client_id=(select auth.uid()));
create policy "clients_create_own_change_requests" on public.client_change_requests
  for insert to authenticated with check (
    client_id=(select auth.uid()) and exists(select 1 from public.projects p where p.id=project_id and p.client_id=(select auth.uid()))
  );
create policy "management_reads_change_requests" on public.client_change_requests
  for select to authenticated using (public.is_management_user());

create table public.project_complaints (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  client_id uuid not null references public.profiles(id) on delete restrict,
  subject text not null,
  description text not null,
  status text not null default 'received' check (status in ('received','under_review','awaiting_client','in_progress','resolved','closed')),
  assigned_to uuid references public.profiles(id) on delete set null,
  resolution_note text,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index project_complaints_status_idx on public.project_complaints(status,created_at desc);
alter table public.project_complaints enable row level security;
create policy "clients_read_own_complaints" on public.project_complaints
  for select to authenticated using (client_id=(select auth.uid()));
create policy "clients_create_own_complaints" on public.project_complaints
  for insert to authenticated with check (
    client_id=(select auth.uid()) and exists(select 1 from public.projects p where p.id=project_id and p.client_id=(select auth.uid()))
  );
create policy "management_reads_complaints" on public.project_complaints
  for select to authenticated using (public.is_management_user());
create trigger project_complaints_set_updated_at
  before update on public.project_complaints
  for each row execute procedure public.set_updated_at();
