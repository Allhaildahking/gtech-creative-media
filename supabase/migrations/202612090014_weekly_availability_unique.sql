create unique index if not exists resource_weekly_availability_unique
  on public.resource_weekly_availability(resource_id,day_of_week,starts_at,ends_at);
