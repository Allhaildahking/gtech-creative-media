create table public.booking_waitlist (
  id uuid primary key default gen_random_uuid(),
  booking_request_id uuid not null unique references public.booking_requests(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','notified','cancelled','converted')),
  created_at timestamptz not null default now(),
  last_checked_at timestamptz,
  notified_at timestamptz,
  check_count integer not null default 0
);
create index booking_waitlist_pending_idx on public.booking_waitlist(status,created_at)
  where status='pending';
alter table public.booking_waitlist enable row level security;

create policy "management_reads_booking_waitlist"
  on public.booking_waitlist for select to authenticated
  using (public.is_management_user());

create policy "clients_read_own_booking_waitlist"
  on public.booking_waitlist for select to authenticated
  using (exists (
    select 1 from public.projects p
    where p.id=project_id and p.client_id=(select auth.uid())
  ));
