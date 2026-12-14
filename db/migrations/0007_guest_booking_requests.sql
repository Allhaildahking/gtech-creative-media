-- Preserve structured booking intent for guests before they create or verify an account.
create table if not exists public.guest_booking_requests (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  full_name text not null check (length(btrim(full_name)) between 2 and 100),
  email text not null,
  phone text not null check (length(btrim(phone)) between 7 and 24),
  service_lines jsonb not null check (jsonb_typeof(service_lines)='array' and jsonb_array_length(service_lines)>0),
  event_days jsonb not null check (jsonb_typeof(event_days)='array' and jsonb_array_length(event_days)>0),
  notes text not null default '',
  subject_is_minor boolean not null default false,
  guardian_name text,
  guardian_relationship text,
  guardian_confirmed boolean not null default false,
  status text not null default 'new' check (status in ('new','contacted','converted','closed','spam')),
  converted_project_id uuid references public.projects(id) on delete set null,
  source text not null default 'website',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (not subject_is_minor or (guardian_confirmed and guardian_name is not null and guardian_relationship is not null))
);

create index if not exists guest_booking_requests_status_created_idx
  on public.guest_booking_requests(status,created_at desc);
create index if not exists guest_booking_requests_email_idx
  on public.guest_booking_requests(lower(email));

drop trigger if exists guest_booking_requests_set_updated_at on public.guest_booking_requests;
create trigger guest_booking_requests_set_updated_at
  before update on public.guest_booking_requests
  for each row execute function public.set_updated_at();
