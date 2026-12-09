alter table public.projects
  add column if not exists subject_is_minor boolean not null default false,
  add column if not exists guardian_name text,
  add column if not exists guardian_relationship text,
  add column if not exists guardian_confirmed boolean not null default false,
  add constraint project_guardian_consent_check check (
    not subject_is_minor
    or (guardian_confirmed and guardian_name is not null and guardian_relationship is not null)
  );
