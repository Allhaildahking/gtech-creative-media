-- Seed the agreed Stage One service catalogue without inventing package prices or resource capacity.
begin;
insert into public.service_categories(name,slug,sort_order) values
 ('Photography','photography',1),
 ('Videography','videography',2),
 ('Cinematography','cinematography',3),
 ('Content creation','content-creation',4),
 ('Event coverage','event-coverage',5),
 ('Graphic design','graphic-design',6)
on conflict (slug) do nothing;

insert into public.services(category_id,name,slug,description,starting_price_ngn,default_duration_minutes,duration_is_configured,is_published)
select c.id,v.name,v.slug,v.description,0,60,false,true
from (values
 ('Photography','photography','Portraits, celebrations, weddings and brand imagery.'),
 ('Videography','videography','Event films, promotional videos and brand stories.'),
 ('Cinematography','cinematography','Cinematic storytelling and visual production.'),
 ('Content creation','content-creation','Social content, reels and branded media.'),
 ('Event coverage','event-coverage','Photography and video coverage for events.'),
 ('Graphic design','graphic-design','Brand identity, promotional graphics and digital design.')
) as v(name,slug,description)
join public.service_categories c on c.slug=v.slug
on conflict (slug) do nothing;

insert into public.service_packages(service_id,name,description,price_ngn,inclusions,is_active)
select s.id,p.name,'Custom quote. GTECH will confirm scope and deliverables before issuing the invoice.',0,'[]'::jsonb,true
from public.services s
cross join (values ('Basic'),('Standard'),('Premium'),('Elite')) as p(name)
where s.slug in ('photography','videography','cinematography','content-creation','event-coverage','graphic-design')
on conflict (service_id,name) do nothing;
commit;
