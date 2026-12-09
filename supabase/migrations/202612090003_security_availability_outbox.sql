-- GTECH Stage 1 security, resource availability, webhook idempotency and notification outbox.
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
      and p.role in ('manager','finance','admin')
  );
$$;

create or replace function public.is_admin_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'admin'
  );
$$;

revoke all on function public.is_management_user() from public, anon;
revoke all on function public.is_admin_user() from public, anon;
grant execute on function public.is_management_user() to authenticated;
grant execute on function public.is_admin_user() to authenticated;

create policy "management_reads_all_profiles" on public.profiles
  for select to authenticated using (public.is_management_user());
create policy "management_reads_all_projects" on public.projects
  for select to authenticated using (public.is_management_user());
create policy "management_reads_project_services" on public.project_services
  for select to authenticated using (public.is_management_user());
create policy "management_reads_event_segments" on public.event_segments
  for select to authenticated using (public.is_management_user());
create policy "management_reads_booking_requests" on public.booking_requests
  for select to authenticated using (public.is_management_user());
create policy "management_reads_booking_events" on public.booking_events
  for select to authenticated using (public.is_management_user());
create policy "management_reads_quotes" on public.project_quotes
  for select to authenticated using (public.is_management_user());
create policy "management_reads_invoices" on public.invoices
  for select to authenticated using (public.is_management_user());
create policy "management_reads_payments" on public.payment_transactions
  for select to authenticated using (public.is_management_user());
create policy "management_reads_payment_allocations" on public.payment_allocations
  for select to authenticated using (public.is_management_user());
create policy "management_reads_refunds" on public.refund_records
  for select to authenticated using (public.is_management_user());
create policy "management_reads_tasks" on public.project_tasks
  for select to authenticated using (public.is_management_user());
create policy "assigned_staff_reads_tasks" on public.project_tasks
  for select to authenticated using (assigned_to = (select auth.uid()));
create policy "management_reads_staff_profiles" on public.staff_profiles
  for select to authenticated using (public.is_management_user());
create policy "staff_reads_own_staff_profile" on public.staff_profiles
  for select to authenticated using (user_id = (select auth.uid()));
create policy "management_reads_staff_skills" on public.staff_skills
  for select to authenticated using (public.is_management_user());
create policy "staff_reads_own_skills" on public.staff_skills
  for select to authenticated using (staff_user_id = (select auth.uid()));
create policy "management_reads_resources" on public.resources
  for select to authenticated using (public.is_management_user());
create policy "management_reads_resource_skills" on public.resource_skills
  for select to authenticated using (public.is_management_user());
create policy "management_reads_allocations" on public.resource_allocations
  for select to authenticated using (public.is_management_user());
create policy "management_reads_audit_log" on public.audit_log
  for select to authenticated using (public.is_management_user());
create policy "management_reads_client_reviews" on public.client_reviews
  for select to authenticated using (public.is_management_user());
create policy "public_reads_approved_reviews" on public.client_reviews
  for select to anon, authenticated using (status = 'approved');

-- Clients may submit a review only for their own completed project.
create policy "clients_submit_review_for_completed_project" on public.client_reviews
  for insert to authenticated with check (
    client_id = (select auth.uid())
    and exists (
      select 1 from public.projects p
      where p.id = project_id and p.client_id = (select auth.uid()) and p.status = 'completed'
    )
  );

-- Payment allocation rows are visible only to the invoice owner or management.
create policy "clients_read_own_payment_allocations" on public.payment_allocations
  for select to authenticated using (
    exists (
      select 1 from public.invoices i
      join public.projects p on p.id = i.project_id
      where i.id = invoice_id and p.client_id = (select auth.uid())
    )
  );
create policy "clients_read_own_refunds" on public.refund_records
  for select to authenticated using (
    exists (
      select 1 from public.payment_transactions pt
      join public.projects p on p.id = pt.project_id
      where pt.id = payment_id and p.client_id = (select auth.uid())
    )
  );

-- Keep the self-service profile surface narrow: no role or staff flags are client-writable.
revoke update on public.profiles from anon, authenticated;
grant update(full_name, phone) on public.profiles to authenticated;

create table public.resource_weekly_availability (
  id uuid primary key default gen_random_uuid(),
  resource_id uuid not null references public.resources(id) on delete cascade,
  day_of_week smallint not null check (day_of_week between 0 and 6),
  starts_at time not null,
  ends_at time not null,
  timezone text not null default 'Africa/Lagos',
  valid_from date,
  valid_until date,
  check (ends_at > starts_at),
  check (valid_until is null or valid_from is null or valid_until >= valid_from)
);
create index resource_weekly_availability_lookup_idx
  on public.resource_weekly_availability(resource_id, day_of_week);

create table public.resource_availability_exceptions (
  id uuid primary key default gen_random_uuid(),
  resource_id uuid not null references public.resources(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  exception_type text not null check (exception_type in ('unavailable','available')),
  reason text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index resource_availability_exceptions_lookup_idx
  on public.resource_availability_exceptions(resource_id, starts_at, ends_at);

create table public.staff_leave_requests (
  id uuid primary key default gen_random_uuid(),
  staff_user_id uuid not null references public.staff_profiles(user_id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  reason text,
  status text not null default 'pending' check (status in ('pending','approved','rejected','cancelled')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index staff_leave_requests_staff_idx on public.staff_leave_requests(staff_user_id, starts_at);

create table public.payment_webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  provider_event_id text not null,
  event_type text not null,
  signature_verified boolean not null default false,
  processing_status text not null default 'received' check (processing_status in ('received','processing','processed','failed','ignored')),
  payload jsonb not null,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  error_message text,
  unique(provider, provider_event_id)
);
create index payment_webhook_events_status_idx on public.payment_webhook_events(processing_status, received_at);

create table public.notification_outbox (
  id uuid primary key default gen_random_uuid(),
  recipient_user_id uuid references public.profiles(id) on delete set null,
  recipient_email text,
  channel text not null default 'email' check (channel in ('email','whatsapp')),
  template_key text not null,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending','processing','sent','failed','cancelled')),
  attempts integer not null default 0 check (attempts >= 0),
  next_attempt_at timestamptz not null default now(),
  sent_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  check (recipient_user_id is not null or recipient_email is not null)
);
create index notification_outbox_due_idx on public.notification_outbox(status, next_attempt_at)
  where status in ('pending','failed');

alter table public.resource_weekly_availability enable row level security;
alter table public.resource_availability_exceptions enable row level security;
alter table public.staff_leave_requests enable row level security;
alter table public.payment_webhook_events enable row level security;
alter table public.notification_outbox enable row level security;

create policy "management_reads_resource_weekly_availability" on public.resource_weekly_availability
  for select to authenticated using (public.is_management_user());
create policy "management_reads_resource_exceptions" on public.resource_availability_exceptions
  for select to authenticated using (public.is_management_user());
create policy "management_reads_staff_leave" on public.staff_leave_requests
  for select to authenticated using (public.is_management_user());
create policy "staff_reads_own_leave" on public.staff_leave_requests
  for select to authenticated using (staff_user_id = (select auth.uid()));
create policy "staff_requests_own_leave" on public.staff_leave_requests
  for insert to authenticated with check (staff_user_id = (select auth.uid()));
create policy "staff_reads_own_task_project" on public.projects
  for select to authenticated using (
    exists(select 1 from public.project_tasks t where t.project_id = projects.id and t.assigned_to = (select auth.uid()))
  );
create policy "staff_reads_assigned_project_services" on public.project_services
  for select to authenticated using (
    exists(select 1 from public.project_tasks t where t.project_id = project_services.project_id and t.assigned_to = (select auth.uid()))
  );
create policy "staff_reads_assigned_event_segments" on public.event_segments
  for select to authenticated using (
    exists(select 1 from public.project_tasks t where t.project_id = event_segments.project_id and t.assigned_to = (select auth.uid()))
  );

-- These queues are service-role only. They contain internal provider payloads and delivery state.
