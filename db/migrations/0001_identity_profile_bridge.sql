-- GTECH on Neon: application-owned profile records.
-- Neon Auth owns neon_auth tables; this migration deliberately does not alter them.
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
  -- Identity UUID is copied from the verified Neon Auth session.
  -- No FK is added to Neon-managed tables: their ownership is provider-controlled.
  id uuid primary key,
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

commit;
