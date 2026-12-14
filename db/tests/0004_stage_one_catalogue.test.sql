begin;
do $$
declare
  v_services integer;
  v_packages integer;
  v_unconfigured integer;
begin
  select count(*) into v_services from public.services
   where slug in ('photography','videography','cinematography','content-creation','event-coverage','graphic-design') and is_published;
  select count(*) into v_packages from public.service_packages p join public.services s on s.id=p.service_id
   where s.slug in ('photography','videography','cinematography','content-creation','event-coverage','graphic-design')
     and p.name in ('Basic','Standard','Premium','Elite') and p.is_active;
  select count(*) into v_unconfigured from public.services
   where slug in ('photography','videography','cinematography','content-creation','event-coverage','graphic-design')
     and (duration_is_configured=false or default_duration_minutes<>300);
  if v_services<>6 then raise exception 'Expected six published Stage One services, got %',v_services; end if;
  if v_packages<>24 then raise exception 'Expected 24 editable package tiers, got %',v_packages; end if;
  if v_unconfigured<>0 then raise exception 'All six Stage One services must use the confirmed five-hour default estimate.'; end if;
end
$$;
rollback;
