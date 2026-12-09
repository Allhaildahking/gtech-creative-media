-- Durations are intentionally unconfigured until Golden sets operational values.
alter table public.services
  add column if not exists duration_is_configured boolean not null default false;
