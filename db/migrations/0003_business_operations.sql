-- Supplemental GTECH schema: staff mapping, finance, client support, consent, portfolio and waitlist.
-- All authorization is enforced in server-side repositories; Supabase RLS statements are not portable.
alter table public.staff_profiles
  add column if not exists resource_id uuid unique references public.resources(id) on delete set null;

alter table public.service_packages
  add column if not exists is_starting_price boolean not null default false;

alter table public.resource_availability_exceptions
  add column if not exists source_leave_request_id uuid unique references public.staff_leave_requests(id) on delete cascade;

create table if not exists public.service_price_history (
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

create table if not exists public.media_consents (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  client_id uuid not null references public.profiles(id) on delete restrict,
  purpose text not null check (purpose in ('website','social_media','advertising','portfolio','other')),
  granted boolean not null default false,
  granted_at timestamptz,
  withdrawn_at timestamptz,
  evidence_note text,
  recorded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists media_consents_project_idx on public.media_consents(project_id, purpose, created_at desc);

alter table public.projects
  add column if not exists client_email text,
  add column if not exists client_phone text;

alter table public.services
  add column if not exists duration_is_configured boolean not null default false;

create table if not exists public.client_change_requests (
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

create table if not exists public.project_complaints (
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

create index if not exists client_change_requests_status_idx on public.client_change_requests(status,created_at desc);

create index if not exists project_complaints_status_idx on public.project_complaints(status,created_at desc);

alter table public.event_segments
  add column if not exists duration_pending boolean not null default true;

create table if not exists public.payment_receipts (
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

create index if not exists payment_receipts_project_idx on public.payment_receipts(project_id,issued_at desc);

alter table public.media_consents
  add column if not exists subject_is_minor boolean not null default false,
  add column if not exists guardian_name text,
  add column if not exists guardian_relationship text,
  add column if not exists guardian_confirmed boolean not null default false,
  add constraint media_consent_guardian_check check (
    not granted or not subject_is_minor
    or (guardian_confirmed and guardian_name is not null and guardian_relationship is not null)
  );

alter table public.projects
  add column if not exists subject_is_minor boolean not null default false,
  add column if not exists guardian_name text,
  add column if not exists guardian_relationship text,
  add column if not exists guardian_confirmed boolean not null default false,
  add constraint project_guardian_consent_check check (
    not subject_is_minor
    or (guardian_confirmed and guardian_name is not null and guardian_relationship is not null)
  );

create table if not exists public.business_expenses (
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

create index if not exists business_expenses_project_idx on public.business_expenses(project_id,incurred_at desc);

create index if not exists business_expenses_date_idx on public.business_expenses(incurred_at desc);

create table if not exists public.portfolio_items (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  category text not null,
  alt_text text not null,
  storage_path text not null unique,
  media_type text not null check (media_type in ('image','video')),
  sort_order integer not null default 0,
  is_published boolean not null default false,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists portfolio_items_public_order_idx
  on public.portfolio_items(is_published,sort_order,created_at desc);

alter table public.portfolio_items
  add column source_type text not null default 'owned'
    check (source_type in ('owned','client_consent')),
  add column consent_id uuid references public.media_consents(id) on delete restrict,
  add constraint portfolio_items_consent_source_check
    check (
      (source_type='owned' and consent_id is null)
      or (source_type='client_consent' and consent_id is not null)
    );

alter table public.resource_allocations
  add column staff_leave_request_id uuid unique
  references public.staff_leave_requests(id) on delete cascade;

create table if not exists public.booking_waitlist (
  id uuid primary key default gen_random_uuid(),
  booking_request_id uuid not null unique references public.booking_requests(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','notified','cancelled','converted')),
  created_at timestamptz not null default now(),
  last_checked_at timestamptz,
  notified_at timestamptz,
  check_count integer not null default 0
);

create index if not exists booking_waitlist_pending_idx on public.booking_waitlist(status,created_at)
  where status='pending';

-- Timestamp triggers for application-owned mutable records.
do $$ begin
 if not exists(select 1 from pg_trigger where tgname='project_complaints_set_updated_at') then
  create trigger project_complaints_set_updated_at before update on public.project_complaints for each row execute function public.set_updated_at();
 end if;
 if not exists(select 1 from pg_trigger where tgname='portfolio_items_set_updated_at') then
  create trigger portfolio_items_set_updated_at before update on public.portfolio_items for each row execute function public.set_updated_at();
 end if;
end $$;
