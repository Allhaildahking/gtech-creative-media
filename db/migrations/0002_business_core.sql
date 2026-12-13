-- Core GTECH business schema ported from Supabase migrations 001-006.
-- Supabase RLS policies and auth.uid() functions are intentionally not copied.
-- The application uses server-side Neon Auth identity + explicit repository authorization.
create extension if not exists pgcrypto;
create extension if not exists btree_gist;

do $$ begin
  create type public.booking_status as enum (
    'pending_request','slot_held','deposit_pending',
    'deposit_verified_pending_approval','confirmed',
    'awaiting_client_response','reschedule_requested',
    'in_progress','completed','expired','rejected',
    'cancelled','on_hold'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.resource_kind as enum ('staff','equipment','vehicle','other');
exception when duplicate_object then null; end $$;

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end;
$$;

create table if not exists public.service_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  sort_order integer not null default 0,
  is_published boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.service_categories(id) on delete set null,
  name text not null,
  slug text not null unique,
  description text not null default '',
  starting_price_ngn numeric(12,2) not null default 0 check (starting_price_ngn >= 0),
  default_duration_minutes integer not null check (default_duration_minutes > 0),
  setup_buffer_minutes integer not null default 0 check (setup_buffer_minutes >= 0),
  teardown_buffer_minutes integer not null default 0 check (teardown_buffer_minutes >= 0),
  delivery_min_working_days integer check (delivery_min_working_days >= 0),
  delivery_max_working_days integer check (delivery_max_working_days >= delivery_min_working_days),
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.service_packages (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references public.services(id) on delete restrict,
  name text not null,
  description text not null default '',
  price_ngn numeric(12,2) not null check (price_ngn >= 0),
  inclusions jsonb not null default '[]'::jsonb check (jsonb_typeof(inclusions) = 'array'),
  duration_minutes integer check (duration_minutes > 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(service_id, name)
);

create table if not exists public.service_addons (
  id uuid primary key default gen_random_uuid(),
  service_id uuid references public.services(id) on delete cascade,
  name text not null,
  description text not null default '',
  price_ngn numeric(12,2) not null check (price_ngn >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.staff_profiles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  title text,
  bio text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.staff_skills (
  staff_user_id uuid not null references public.staff_profiles(user_id) on delete cascade,
  skill text not null,
  primary key(staff_user_id, skill)
);

create table if not exists public.resources (
  id uuid primary key default gen_random_uuid(),
  kind public.resource_kind not null,
  name text not null,
  description text not null default '',
  is_active boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.resource_skills (
  resource_id uuid not null references public.resources(id) on delete cascade,
  skill text not null,
  primary key(resource_id, skill)
);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  project_ref text not null unique,
  client_id uuid not null references public.profiles(id) on delete restrict,
  title text not null,
  client_notes text not null default '',
  internal_notes text not null default '',
  status text not null default 'enquiry'
    check (status in ('enquiry','quoted','booked','in_production','awaiting_review','delivery','completed','archived','cancelled','on_hold')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.project_services (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  service_id uuid not null references public.services(id) on delete restrict,
  package_id uuid references public.service_packages(id) on delete set null,
  service_name_snapshot text not null,
  package_name_snapshot text,
  quoted_price_ngn numeric(12,2) not null check (quoted_price_ngn >= 0),
  quantity integer not null default 1 check (quantity > 0),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.event_segments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  label text not null default 'Event coverage',
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  timezone text not null default 'Africa/Lagos',
  location_text text not null,
  client_notes text not null default '',
  internal_notes text not null default '',
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

create table if not exists public.booking_requests (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  status public.booking_status not null default 'pending_request',
  requested_at timestamptz not null default now(),
  response_due_at timestamptz,
  deposit_due_at timestamptz,
  deposit_required_ngn numeric(12,2) not null default 0 check (deposit_required_ngn >= 0),
  client_accepted_at timestamptz,
  approved_by uuid references public.profiles(id) on delete set null,
  approved_at timestamptz,
  rejection_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.booking_holds (
  id uuid primary key default gen_random_uuid(),
  booking_request_id uuid not null unique references public.booking_requests(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  released_at timestamptz,
  check (expires_at > created_at)
);

create table if not exists public.resource_allocations (
  id uuid primary key default gen_random_uuid(),
  resource_id uuid not null references public.resources(id) on delete restrict,
  event_segment_id uuid references public.event_segments(id) on delete cascade,
  booking_request_id uuid references public.booking_requests(id) on delete cascade,
  allocation_kind text not null default 'booking'
    check (allocation_kind in ('hold','booking','manual_block','maintenance')),
  label text,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  released_at timestamptz,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at),
  check (
    (allocation_kind in ('hold','booking') and event_segment_id is not null and booking_request_id is not null)
    or
    (allocation_kind in ('manual_block','maintenance') and event_segment_id is null and booking_request_id is null and label is not null)
  ),
  constraint resource_allocations_no_overlap
    exclude using gist (
      resource_id with =,
      tstzrange(starts_at, ends_at, '[)') with &&
    ) where (released_at is null)
);

create table if not exists public.booking_events (
  id uuid primary key default gen_random_uuid(),
  booking_request_id uuid not null references public.booking_requests(id) on delete cascade,
  from_status public.booking_status,
  to_status public.booking_status not null,
  actor_id uuid references public.profiles(id) on delete set null,
  reason text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists services_category_idx on public.services(category_id, is_published);

create index if not exists service_packages_service_idx on public.service_packages(service_id, is_active);

create index if not exists resources_kind_active_idx on public.resources(kind, is_active);

create index if not exists projects_client_created_idx on public.projects(client_id, created_at desc);

create index if not exists project_services_project_idx on public.project_services(project_id);

create index if not exists event_segments_project_idx on public.event_segments(project_id, starts_at);

create index if not exists booking_requests_project_idx on public.booking_requests(project_id, created_at desc);

create index if not exists booking_requests_status_due_idx on public.booking_requests(status, response_due_at);

create index if not exists booking_holds_expiry_idx on public.booking_holds(expires_at) where released_at is null;

create index if not exists resource_allocations_booking_idx on public.resource_allocations(booking_request_id) where released_at is null;

create index if not exists resource_allocations_segment_idx on public.resource_allocations(event_segment_id);

create index if not exists booking_events_request_created_idx on public.booking_events(booking_request_id, created_at);

create table if not exists public.project_quotes (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete restrict,
  quote_number text not null unique,
  status text not null default 'draft' check (status in ('draft','sent','accepted','rejected','expired','superseded')),
  currency char(3) not null default 'NGN' check (currency = 'NGN'),
  subtotal_ngn numeric(12,2) not null check (subtotal_ngn >= 0),
  discount_ngn numeric(12,2) not null default 0 check (discount_ngn >= 0),
  tax_ngn numeric(12,2) not null default 0 check (tax_ngn >= 0),
  total_ngn numeric(12,2) not null check (total_ngn >= 0),
  deposit_percent numeric(5,2) not null default 60 check (deposit_percent between 0 and 100),
  expires_at timestamptz,
  terms_snapshot text not null default '',
  lines_snapshot jsonb not null check (jsonb_typeof(lines_snapshot) = 'array'),
  created_by uuid references public.profiles(id) on delete set null,
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete restrict,
  quote_id uuid references public.project_quotes(id) on delete set null,
  invoice_number text not null unique,
  status text not null default 'issued' check (status in ('draft','issued','part_paid','paid','void','overdue')),
  currency char(3) not null default 'NGN' check (currency = 'NGN'),
  subtotal_ngn numeric(12,2) not null check (subtotal_ngn >= 0),
  discount_ngn numeric(12,2) not null default 0 check (discount_ngn >= 0),
  tax_ngn numeric(12,2) not null default 0 check (tax_ngn >= 0),
  total_ngn numeric(12,2) not null check (total_ngn >= 0),
  deposit_required_ngn numeric(12,2) not null check (deposit_required_ngn >= 0),
  due_at timestamptz,
  lines_snapshot jsonb not null check (jsonb_typeof(lines_snapshot) = 'array'),
  business_details_snapshot jsonb not null default '{}'::jsonb,
  issued_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.payment_transactions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete restrict,
  invoice_id uuid references public.invoices(id) on delete set null,
  provider text not null check (provider in ('bank_transfer','cash','flutterwave','korapay','other')),
  provider_reference text,
  amount_ngn numeric(12,2) not null check (amount_ngn > 0),
  status text not null default 'pending' check (status in ('pending','succeeded','failed','reversed','refund_pending','refunded','unmatched')),
  is_manual boolean not null default false,
  proof_object_key text,
  verified_by uuid references public.profiles(id) on delete set null,
  verified_at timestamptz,
  provider_payload jsonb not null default '{}'::jsonb,
  received_at timestamptz,
  created_at timestamptz not null default now(),
  unique(provider, provider_reference)
);

create table if not exists public.payment_allocations (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payment_transactions(id) on delete restrict,
  invoice_id uuid not null references public.invoices(id) on delete restrict,
  amount_ngn numeric(12,2) not null check (amount_ngn > 0),
  created_at timestamptz not null default now()
);

create table if not exists public.refund_records (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payment_transactions(id) on delete restrict,
  amount_ngn numeric(12,2) not null check (amount_ngn > 0),
  provider_reference text,
  status text not null default 'pending' check (status in ('pending','succeeded','failed','external_recorded')),
  reason text not null,
  approved_by uuid references public.profiles(id) on delete set null,
  proof_object_key text,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create table if not exists public.project_tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  title text not null,
  description text not null default '',
  status text not null default 'pending' check (status in ('pending','in_progress','under_review','completed','on_hold')),
  assigned_to uuid references public.staff_profiles(user_id) on delete set null,
  due_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.project_deliveries (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  title text not null,
  storage_bucket text not null default 'client-deliveries',
  storage_prefix text not null,
  available_at timestamptz,
  expires_at timestamptz,
  download_enabled boolean not null default false,
  password_hash text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique(storage_bucket, storage_prefix)
);

create table if not exists public.client_reviews (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null unique references public.projects(id) on delete restrict,
  client_id uuid not null references public.profiles(id) on delete restrict,
  rating smallint not null check (rating between 1 and 5),
  review_text text not null default '',
  status text not null default 'pending' check (status in ('pending','approved','rejected','hidden')),
  public_response text,
  moderated_by uuid references public.profiles(id) on delete set null,
  moderated_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  before_data jsonb,
  after_data jsonb,
  request_id text,
  created_at timestamptz not null default now()
);

create index if not exists project_quotes_project_idx on public.project_quotes(project_id, created_at desc);

create index if not exists invoices_project_idx on public.invoices(project_id, created_at desc);

create index if not exists payment_transactions_project_idx on public.payment_transactions(project_id, created_at desc);

create index if not exists payment_transactions_status_idx on public.payment_transactions(status, created_at);

create index if not exists payment_allocations_invoice_idx on public.payment_allocations(invoice_id);

create index if not exists project_tasks_project_idx on public.project_tasks(project_id, status);

create index if not exists project_tasks_assignee_idx on public.project_tasks(assigned_to, status);

create index if not exists project_deliveries_project_idx on public.project_deliveries(project_id);

create index if not exists audit_log_entity_idx on public.audit_log(entity_type, entity_id, created_at desc);

alter table public.event_segments
  add column if not exists buffer_before_minutes integer not null default 0 check (buffer_before_minutes >= 0),
  add column if not exists buffer_after_minutes integer not null default 0 check (buffer_after_minutes >= 0);

create table if not exists public.resource_weekly_availability (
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

create table if not exists public.resource_availability_exceptions (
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

create table if not exists public.staff_leave_requests (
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

create table if not exists public.payment_webhook_events (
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

create table if not exists public.notification_outbox (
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

create index if not exists resource_weekly_availability_lookup_idx
  on public.resource_weekly_availability(resource_id, day_of_week);

create index if not exists resource_availability_exceptions_lookup_idx
  on public.resource_availability_exceptions(resource_id, starts_at, ends_at);

create index if not exists staff_leave_requests_staff_idx on public.staff_leave_requests(staff_user_id, starts_at);

create index if not exists payment_webhook_events_status_idx on public.payment_webhook_events(processing_status, received_at);

create index if not exists notification_outbox_due_idx on public.notification_outbox(status, next_attempt_at)
  where status in ('pending','failed');

alter table public.booking_requests
  add column if not exists invoice_id uuid references public.invoices(id) on delete set null;

create table if not exists public.service_resource_requirements (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references public.services(id) on delete cascade,
  resource_kind public.resource_kind not null,
  skill text,
  quantity integer not null default 1 check (quantity > 0 and quantity <= 20),
  is_required boolean not null default true,
  created_at timestamptz not null default now(),
  unique(service_id, resource_kind, skill)
);

create index if not exists service_resource_requirements_service_idx
  on public.service_resource_requirements(service_id, is_required);

create table if not exists public.enquiries (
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

create index if not exists enquiries_status_created_idx on public.enquiries(status, created_at desc);

create index if not exists enquiries_email_idx on public.enquiries(lower(email));

-- Timestamp maintenance triggers (the profile trigger is defined in migration 0001).
do $$ begin
  if not exists (select 1 from pg_trigger where tgname='services_set_updated_at') then
    create trigger services_set_updated_at before update on public.services for each row execute function public.set_updated_at();
  end if;
  if not exists (select 1 from pg_trigger where tgname='projects_set_updated_at') then
    create trigger projects_set_updated_at before update on public.projects for each row execute function public.set_updated_at();
  end if;
  if not exists (select 1 from pg_trigger where tgname='booking_requests_set_updated_at') then
    create trigger booking_requests_set_updated_at before update on public.booking_requests for each row execute function public.set_updated_at();
  end if;
end $$;
