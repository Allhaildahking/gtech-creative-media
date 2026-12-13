-- GTECH on Neon: application identity/profile bridge.
-- Neon Auth owns neon_auth."user"; this migration only creates app-owned records.
-- Run through the versioned migration runner, never manually against production.
begin;

create schema if not exists app_private;

do $$
begin
  create type public.app_role as enum ('client', 'staff', 'manager', 'finance', 'admin');
exception
  when duplicate_object then null;
end
$$;

create table if not exists public.profiles (
  id uuid primary key references neon_auth."user"(id) on delete cascade,
  full_name text,
  phone text,
  role public.app_role not null default 'client',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_phone_length check (phone is null or length(phone) <= 40)
);

create index if not exists profiles_role_idx on public.profiles(role);

create or replace function app_private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  new.updated_at := now();
  return new;
end;
$function$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function app_private.set_updated_at();

create or replace function app_private.create_profile_for_neon_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  insert into public.profiles (id, full_name)
  values (new.id, nullif(trim(new.name), ''))
  on conflict (id) do nothing;
  return new;
end;
$function$;

drop trigger if exists gtech_profile_after_neon_auth_user_insert on neon_auth."user";
create trigger gtech_profile_after_neon_auth_user_insert
after insert on neon_auth."user"
for each row execute function app_private.create_profile_for_neon_auth_user();

-- Backfill is idempotent and only creates missing client profiles.
insert into public.profiles (id, full_name)
select u.id, nullif(trim(u.name), '')
from neon_auth."user" u
on conflict (id) do nothing;

commit;
