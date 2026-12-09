alter table public.media_consents
  add column if not exists subject_is_minor boolean not null default false,
  add column if not exists guardian_name text,
  add column if not exists guardian_relationship text,
  add column if not exists guardian_confirmed boolean not null default false,
  add constraint media_consent_guardian_check check (
    not granted or not subject_is_minor
    or (guardian_confirmed and guardian_name is not null and guardian_relationship is not null)
  );

create policy "clients_create_own_media_consents" on public.media_consents
  for insert to authenticated with check (
    client_id=(select auth.uid())
    and exists(select 1 from public.projects p where p.id=project_id and p.client_id=(select auth.uid()))
  );
