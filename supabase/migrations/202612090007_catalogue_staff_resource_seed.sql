-- Seed Golden's approved starting catalogue and link staff records to schedulable resources.
alter table public.staff_profiles
  add column if not exists resource_id uuid unique references public.resources(id) on delete set null;

alter table public.service_packages
  add column if not exists is_starting_price boolean not null default false;

insert into public.service_categories(name, slug, sort_order) values
  ('Photography','photography',1),
  ('Film & cinematography','film-cinematography',2),
  ('Content creation','content-creation',3),
  ('Graphic design','graphic-design',4)
on conflict(slug) do nothing;

insert into public.services(category_id,name,slug,description,starting_price_ngn,default_duration_minutes,is_published)
select c.id,v.name,v.slug,v.description,v.price,60,true
from (values
 ('photography','Wedding photography','wedding-photography','Wedding coverage packages. Final quote depends on coverage, location, crew and deliverables.',250000::numeric),
 ('photography','Birthday & celebration photography','birthday-celebration-photography','Photography for birthdays and personal celebrations.',15000::numeric),
 ('photography','Corporate event photography','corporate-event-photography','Professional coverage for corporate events and business gatherings.',100000::numeric),
 ('photography','Brand & product photography','brand-product-photography','Visual content for products, services and brands.',30000::numeric),
 ('photography','Outdoor photography','outdoor-photography','Outdoor portrait and lifestyle photography sessions.',20000::numeric),
 ('film-cinematography','Videography & cinematography','videography-cinematography','Event films, cinematic coverage and promotional video.',40000::numeric),
 ('content-creation','Social media content creation','social-content-creation','Creative content packages for individuals and businesses.',30000::numeric),
 ('graphic-design','Graphic design & branding','graphic-design-branding','Flyers, social design, brand identity and complete branding.',5000::numeric)
) as v(category_slug,name,slug,description,price)
join public.service_categories c on c.slug = v.category_slug
on conflict(slug) do nothing;

insert into public.service_packages(service_id,name,price_ngn,inclusions)
select s.id,p.package_name,p.price,'[]'::jsonb
from (values
 ('wedding-photography','Basic',250000::numeric),
 ('wedding-photography','Standard',350000::numeric),
 ('wedding-photography','Premium',480000::numeric),
 ('wedding-photography','Elite',650000::numeric),
 ('birthday-celebration-photography','Basic',15000::numeric),
 ('birthday-celebration-photography','Standard',25000::numeric),
 ('birthday-celebration-photography','Premium',35000::numeric),
 ('birthday-celebration-photography','Elite',50000::numeric),
 ('corporate-event-photography','Basic',100000::numeric),
 ('corporate-event-photography','Standard',180000::numeric),
 ('corporate-event-photography','Premium',300000::numeric),
 ('corporate-event-photography','Elite',450000::numeric),
 ('brand-product-photography','Basic',30000::numeric),
 ('brand-product-photography','Standard',50000::numeric),
 ('brand-product-photography','Premium',85000::numeric),
 ('brand-product-photography','Elite',150000::numeric),
 ('outdoor-photography','Basic',20000::numeric),
 ('outdoor-photography','Standard',30000::numeric),
 ('outdoor-photography','Premium',45000::numeric),
 ('outdoor-photography','Elite',65000::numeric),
 ('videography-cinematography','Basic',40000::numeric),
 ('videography-cinematography','Standard',75000::numeric),
 ('videography-cinematography','Premium',120000::numeric),
 ('videography-cinematography','Elite',200000::numeric),
 ('social-content-creation','Basic',30000::numeric),
 ('social-content-creation','Standard',60000::numeric),
 ('social-content-creation','Premium',100000::numeric),
 ('social-content-creation','Elite',180000::numeric)
) as p(service_slug,package_name,price)
join public.services s on s.slug = p.service_slug
on conflict(service_id,name) do nothing;

insert into public.service_packages(service_id,name,price_ngn,inclusions)
select s.id,p.package_name,p.price,'[]'::jsonb
from (values
 ('Basic flyer',5000::numeric),
 ('Premium flyer',10000::numeric),
 ('Social media bundle',25000::numeric),
 ('Brand identity',50000::numeric),
 ('Complete branding',100000::numeric)
) as p(package_name,price)
join public.services s on s.slug = 'graphic-design-branding'
on conflict(service_id,name) do nothing;

insert into public.service_resource_requirements(service_id,resource_kind,skill,quantity,is_required)
select s.id,'staff'::public.resource_kind,v.skill,1,true
from (values
 ('wedding-photography','photographer'),
 ('birthday-celebration-photography','photographer'),
 ('corporate-event-photography','photographer'),
 ('brand-product-photography','photographer'),
 ('outdoor-photography','photographer'),
 ('videography-cinematography','videographer'),
 ('social-content-creation','content_creator'),
 ('graphic-design-branding','graphic_designer')
) as v(service_slug,skill)
join public.services s on s.slug = v.service_slug
on conflict(service_id,resource_kind,skill) do nothing;

update public.service_packages sp
set is_starting_price = true
from public.services s
where sp.service_id = s.id
  and ((s.slug = 'wedding-photography' and sp.name = 'Elite')
    or (s.slug = 'corporate-event-photography' and sp.name = 'Elite')
    or (s.slug = 'brand-product-photography' and sp.name = 'Elite')
    or (s.slug = 'videography-cinematography' and sp.name = 'Elite'));

update public.service_packages sp
set is_starting_price = true
where sp.service_id = (select id from public.services where slug = 'graphic-design-branding')
  and sp.name = 'Complete branding';

create or replace function public.sync_staff_skill_to_resource()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_resource_id uuid;
begin
  select sp.resource_id into v_resource_id
  from public.staff_profiles sp
  where sp.user_id = coalesce(new.staff_user_id, old.staff_user_id);

  if v_resource_id is not null then
    if tg_op = 'DELETE' or (tg_op = 'UPDATE' and old.skill is distinct from new.skill) then
      delete from public.resource_skills
      where resource_id = v_resource_id and skill = old.skill;
    end if;
    if tg_op <> 'DELETE' then
      insert into public.resource_skills(resource_id,skill)
      values(v_resource_id,new.skill)
      on conflict(resource_id,skill) do nothing;
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

create trigger staff_skill_resource_sync
  after insert or update or delete on public.staff_skills
  for each row execute procedure public.sync_staff_skill_to_resource();

create or replace function public.sync_staff_profile_resource_skills()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.resource_id is not null then
    insert into public.resource_skills(resource_id,skill)
    select new.resource_id, ss.skill
    from public.staff_skills ss
    where ss.staff_user_id = new.user_id
    on conflict(resource_id,skill) do nothing;
  end if;
  return new;
end;
$$;

create trigger staff_profile_resource_skill_sync
  after insert or update of resource_id on public.staff_profiles
  for each row execute procedure public.sync_staff_profile_resource_skills();

-- Approved leave blocks the schedulable staff resource as well as explicit availability exceptions.


alter table public.resource_availability_exceptions
  add column if not exists source_leave_request_id uuid unique references public.staff_leave_requests(id) on delete cascade;

create or replace function public.sync_approved_staff_leave()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_resource_id uuid;
begin
  select sp.resource_id into v_resource_id
  from public.staff_profiles sp where sp.user_id = new.staff_user_id;

  if new.status = 'approved' and v_resource_id is not null then
    insert into public.resource_availability_exceptions(
      resource_id, starts_at, ends_at, exception_type, reason, reviewed_by, source_leave_request_id
    ) values (
      v_resource_id, new.starts_at, new.ends_at, 'unavailable',
      coalesce(new.reason,'Approved staff leave'), new.reviewed_by, new.id
    )
    on conflict(source_leave_request_id) do update
      set starts_at = excluded.starts_at,
          ends_at = excluded.ends_at,
          reason = excluded.reason,
          created_by = excluded.reviewed_by;
  else
    delete from public.resource_availability_exceptions
    where source_leave_request_id = new.id;
  end if;
  return new;
end;
$$;

create trigger approved_staff_leave_resource_block
  after insert or update of status, starts_at, ends_at on public.staff_leave_requests
  for each row execute procedure public.sync_approved_staff_leave();
