create or replace function public.unpublish_portfolio_on_consent_withdrawal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.granted = true and (new.granted = false or new.withdrawn_at is not null) then
    update public.portfolio_items
      set is_published = false, updated_at = now()
    where consent_id = old.id and is_published = true;
  end if;
  return new;
end;
$$;

create trigger media_consent_unpublishes_portfolio
  after update of granted, withdrawn_at on public.media_consents
  for each row execute procedure public.unpublish_portfolio_on_consent_withdrawal();
