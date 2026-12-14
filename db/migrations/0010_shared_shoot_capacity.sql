-- Model GTECH's current one-shoot-at-a-time operating capacity without inventing staff or equipment inventory.
begin;

insert into public.resources(kind,name,description,is_active,metadata)
select 'other'::public.resource_kind,
       'GTECH shoot slot',
       'Shared single-capacity slot representing GTECH accepting one shoot at a time.',
       true,
       '{"capacity":1,"shared":true,"purpose":"shoot-slot"}'::jsonb
where not exists (
  select 1 from public.resources
  where kind='other'::public.resource_kind and name='GTECH shoot slot'
);

update public.services
   set default_duration_minutes=300,
       duration_is_configured=true,
       updated_at=now()
 where is_published;

insert into public.service_resource_requirements(service_id,resource_kind,skill,quantity,is_required)
select id,'other'::public.resource_kind,null,1,true
  from public.services
 where is_published
on conflict(service_id,resource_kind,skill)
do update set quantity=1,is_required=true;

commit;
