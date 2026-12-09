-- Every launch service must account for equipment as well as qualified staff.
-- A generic equipment slot is the conservative baseline; management can add
-- service-specific skills and quantities as the real inventory is registered.
insert into public.service_resource_requirements(service_id,resource_kind,skill,quantity,is_required)
select s.id,'equipment'::public.resource_kind,null,1,true
from public.services s
where s.is_published
on conflict(service_id,resource_kind,skill) do nothing;
