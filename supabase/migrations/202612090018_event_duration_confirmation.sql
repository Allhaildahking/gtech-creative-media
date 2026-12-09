-- Explicitly mark requested event windows as provisional until management confirms coverage duration.
alter table public.event_segments
  add column if not exists duration_pending boolean not null default true;
