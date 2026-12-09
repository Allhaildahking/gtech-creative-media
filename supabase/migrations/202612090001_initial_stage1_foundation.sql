-- GTECH Stage 1 foundation: identity, catalogue, projects, scheduling and collision protection.
-- Apply only to a dedicated development Supabase project first.
create extension if not exists pgcrypto;
create extension if not exists btree_gist;

create type public.app_role as enum ('client', 'staff', 'manager', 'finance', 'admin');
create type public.booking_status as enum (
  'pending_request', 'slot_held', 'deposit_pending',
  'deposit_verified_pending_approval', 'confirmed',
  'awaiting_client_response', 'reschedule_requested',
  'in_progress', 'completed', 'expired', 'rejected',
  'cancelled', 'on_hold'
);
create type public.resource_kind as enum ('staff', 'equipment', 'vehicle', 'other');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone text,
  role public.app_role not null default 'client',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, nullif(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute procedure public.set_updated_at();

create table public.service_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  sort_order integer not null default 0,
  is_published boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.services (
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
create index services_category_idx on public.services(category_id, is_published);

create trigger services_set_updated_at
  before update on public.services
  for each row execute procedure public.set_updated_at();

create table public.service_packages (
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
create index service_packages_service_idx on public.service_packages(service_id, is_active);

create table public.service_addons (
  id uuid primary key default gen_random_uuid(),
  service_id uuid references public.services(id) on delete cascade,
  name text not null,
  description text not null default '',
  price_ngn numeric(12,2) not null check (price_ngn >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.staff_profiles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  title text,
  bio text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.staff_skills (
  staff_user_id uuid not null references public.staff_profiles(user_id) on delete cascade,
  skill text not null,
  primary key(staff_user_id, skill)
);

create table public.resources (
  id uuid primary key default gen_random_uuid(),
  kind public.resource_kind not null,
  name text not null,
  description text not null default '',
  is_active boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index resources_kind_active_idx on public.resources(kind, is_active);

create table public.resource_skills (
  resource_id uuid not null references public.resources(id) on delete cascade,
  skill text not null,
  primary key(resource_id, skill)
);

create table public.projects (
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
create index projects_client_created_idx on public.projects(client_id, created_at desc);

create trigger projects_set_updated_at
  before update on public.projects
  for each row execute procedure public.set_updated_at();

create table public.project_services (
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
create index project_services_project_idx on public.project_services(project_id);

create table public.event_segments (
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
create index event_segments_project_idx on public.event_segments(project_id, starts_at);

create table public.booking_requests (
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
create index booking_requests_project_idx on public.booking_requests(project_id, created_at desc);
create index booking_requests_status_due_idx on public.booking_requests(status, response_due_at);

create trigger booking_requests_set_updated_at
  before update on public.booking_requests
  for each row execute procedure public.set_updated_at();

create table public.booking_holds (
  id uuid primary key default gen_random_uuid(),
  booking_request_id uuid not null unique references public.booking_requests(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  released_at timestamptz,
  check (expires_at > created_at)
);
create index booking_holds_expiry_idx on public.booking_holds(expires_at) where released_at is null;

create table public.resource_allocations (
  id uuid primary key default gen_random_uuid(),
  resource_id uuid not null references public.resources(id) on delete restrict,
  event_segment_id uuid not null references public.event_segments(id) on delete cascade,
  booking_request_id uuid not null references public.booking_requests(id) on delete cascade,
  allocation_kind text not null default 'booking'
    check (allocation_kind in ('hold','booking','manual_block','maintenance')),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  released_at timestamptz,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at),
  constraint resource_allocations_no_overlap
    exclude using gist (
      resource_id with =,
      tstzrange(starts_at, ends_at, '[)') with &&
    ) where (released_at is null)
);
create index resource_allocations_booking_idx on public.resource_allocations(booking_request_id) where released_at is null;
create index resource_allocations_segment_idx on public.resource_allocations(event_segment_id);

create table public.manual_blocks (
  id uuid primary key default gen_random_uuid(),
  resource_id uuid references public.resources(id) on delete cascade,
  label text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  reason text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index manual_blocks_resource_time_idx on public.manual_blocks(resource_id, starts_at, ends_at);

create table public.booking_events (
  id uuid primary key default gen_random_uuid(),
  booking_request_id uuid not null references public.booking_requests(id) on delete cascade,
  from_status public.booking_status,
  to_status public.booking_status not null,
  actor_id uuid references public.profiles(id) on delete set null,
  reason text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index booking_events_request_created_idx on public.booking_events(booking_request_id, created_at);

-- RLS starts deny-by-default. Admin mutations will be exposed through narrowly scoped
-- server-side domain functions after the trusted role/permission layer is implemented.
alter table public.profiles enable row level security;
alter table public.service_categories enable row level security;
alter table public.services enable row level security;
alter table public.service_packages enable row level security;
alter table public.service_addons enable row level security;
alter table public.staff_profiles enable row level security;
alter table public.staff_skills enable row level security;
alter table public.resources enable row level security;
alter table public.resource_skills enable row level security;
alter table public.projects enable row level security;
alter table public.project_services enable row level security;
alter table public.event_segments enable row level security;
alter table public.booking_requests enable row level security;
alter table public.booking_holds enable row level security;
alter table public.resource_allocations enable row level security;
alter table public.manual_blocks enable row level security;
alter table public.booking_events enable row level security;

create policy "profiles_read_own" on public.profiles
  for select to authenticated using (id = (select auth.uid()));

create policy "published_categories_are_public" on public.service_categories
  for select to anon, authenticated using (is_published);

create policy "published_services_are_public" on public.services
  for select to anon, authenticated using (is_published);

create policy "active_packages_of_published_services_are_public" on public.service_packages
  for select to anon, authenticated using (
    is_active and exists (
      select 1 from public.services s
      where s.id = service_id and s.is_published
    )
  );

create policy "active_addons_are_public" on public.service_addons
  for select to anon, authenticated using (
    is_active and (service_id is null or exists (
      select 1 from public.services s where s.id = service_id and s.is_published
    ))
  );

create policy "clients_read_own_projects" on public.projects
  for select to authenticated using (client_id = (select auth.uid()));

create policy "clients_create_own_projects" on public.projects
  for insert to authenticated with check (client_id = (select auth.uid()));

create policy "clients_read_own_project_services" on public.project_services
  for select to authenticated using (
    exists (select 1 from public.projects p where p.id = project_id and p.client_id = (select auth.uid()))
  );

create policy "clients_read_own_event_segments" on public.event_segments
  for select to authenticated using (
    exists (select 1 from public.projects p where p.id = project_id and p.client_id = (select auth.uid()))
  );

create policy "clients_read_own_booking_requests" on public.booking_requests
  for select to authenticated using (
    exists (select 1 from public.projects p where p.id = project_id and p.client_id = (select auth.uid()))
  );

create policy "clients_read_own_booking_events" on public.booking_events
  for select to authenticated using (
    exists (
      select 1 from public.booking_requests b
      join public.projects p on p.id = b.project_id
      where b.id = booking_request_id and p.client_id = (select auth.uid())
    )
  );

-- Holds, allocations, manual blocks, staff and internal notes intentionally have
-- no client-facing policy. Access is added through audited server-side operations.
