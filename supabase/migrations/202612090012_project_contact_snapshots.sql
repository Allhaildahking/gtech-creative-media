-- Booking contact details are retained with each project snapshot.
alter table public.projects
  add column if not exists client_email text,
  add column if not exists client_phone text;
