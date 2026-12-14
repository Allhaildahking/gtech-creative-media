-- Remaining portable integrity rule and conservative default resource requirements.
-- The final hold transaction must re-check all resources; this seed only defines defaults.
create unique index if not exists resource_weekly_availability_unique
  on public.resource_weekly_availability(resource_id,day_of_week,starts_at,ends_at);

insert into public.service_resource_requirements(service_id,resource_kind,skill,quantity,is_required)
select s.id,'equipment'::public.resource_kind,null,1,true
from public.services s
where s.is_published
on conflict(service_id,resource_kind,skill) do nothing;

-- Media stays private in Cloudflare R2. No Supabase Storage schema or public bucket is created.
