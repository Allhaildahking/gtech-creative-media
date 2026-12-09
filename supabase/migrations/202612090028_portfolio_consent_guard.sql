alter table public.portfolio_items
  add column source_type text not null default 'owned'
    check (source_type in ('owned','client_consent')),
  add column consent_id uuid references public.media_consents(id) on delete restrict,
  add constraint portfolio_items_consent_source_check
    check (
      (source_type='owned' and consent_id is null)
      or (source_type='client_consent' and consent_id is not null)
    );
