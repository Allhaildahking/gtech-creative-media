-- Regression coverage for complete event windows and guardian consent persistence.
begin;

do $$
declare
  v_service uuid := gen_random_uuid();
  v_package uuid := gen_random_uuid();
  v_resource uuid := gen_random_uuid();
  v_project_one uuid := gen_random_uuid();
  v_project_two uuid := gen_random_uuid();
  v_invoice_one uuid := gen_random_uuid();
  v_invoice_two uuid := gen_random_uuid();
  v_booking_one uuid := gen_random_uuid();
  v_booking_two uuid := gen_random_uuid();
  v_guest uuid := gen_random_uuid();
  v_start timestamptz := (date_trunc('day', now() at time zone 'Africa/Lagos') + interval '3 days 8 hours 11 minutes') at time zone 'Africa/Lagos';
  v_end timestamptz;
  v_alloc_start timestamptz;
  v_alloc_end timestamptz;
  v_blocked boolean := false;
begin
  v_end := v_start + interval '2 hours 49 minutes';

  insert into public.services(id,name,slug,description,starting_price_ngn,default_duration_minutes,is_published,duration_is_configured)
  values(v_service,'Regression test photography','regression-'||replace(v_service::text,'-',''),'test only',10000,60,true,true);
  insert into public.service_packages(id,service_id,name,price_ngn,duration_minutes,is_active)
  values(v_package,v_service,'Regression test 60-minute package',10000,60,true);
  insert into public.service_resource_requirements(service_id,resource_kind,quantity,is_required)
  values(v_service,'equipment',1,true);
  insert into public.resources(id,kind,name,is_active)
  values(v_resource,'equipment','Regression test camera kit',true);

  insert into public.projects(id,project_ref,client_id,title,status,subject_is_minor,guardian_name,guardian_relationship,guardian_confirmed)
  values(v_project_one,'REG-'||upper(substr(replace(v_project_one::text,'-',''),1,8)),null,'Regression event 08:11-11:00','quoted',true,'Test Guardian','Parent',true);
  insert into public.project_services(project_id,service_id,package_id,service_name_snapshot,package_name_snapshot,quoted_price_ngn,quantity)
  values(v_project_one,v_service,v_package,'Regression test photography','Regression test 60-minute package',10000,1);
  insert into public.event_segments(project_id,label,starts_at,ends_at,duration_pending,timezone,location_text)
  values(v_project_one,'Regression event',v_start,v_end,false,'Africa/Lagos','Test location');
  insert into public.invoices(id,project_id,invoice_number,status,subtotal_ngn,total_ngn,deposit_required_ngn,lines_snapshot)
  values(v_invoice_one,v_project_one,'REG-'||upper(substr(replace(v_invoice_one::text,'-',''),1,8)),'issued',10000,10000,6000,'[]'::jsonb);
  insert into public.booking_requests(id,project_id,invoice_id,status,deposit_required_ngn)
  values(v_booking_one,v_project_one,v_invoice_one,'pending_request',6000);

  insert into public.guest_booking_requests(id,reference,full_name,email,phone,service_lines,event_days,subject_is_minor,guardian_name,guardian_relationship,guardian_confirmed)
  values(v_guest,'REG-'||upper(substr(replace(v_guest::text,'-',''),1,8)),'Regression Test Minor','regression-minor@example.invalid','08000000000',
    jsonb_build_array(jsonb_build_object('serviceName','Regression test photography','packageName','Regression test 60-minute package','durationMinutes',60)),
    jsonb_build_array(jsonb_build_object('startsAt',v_start,'endsAt',v_end,'location','Test location')),
    true,'Test Guardian','Parent',true);

  perform * from public.create_booking_hold_auto(null,v_project_one,v_invoice_one,6000);
  select starts_at,ends_at into v_alloc_start,v_alloc_end
    from public.resource_allocations where booking_request_id=v_booking_one and released_at is null;
  if v_alloc_start <> v_start or v_alloc_end <> v_end + interval '150 minutes' then
    raise exception 'Event allocation % to % did not preserve 08:11 start plus one 150-minute post-shoot gap for event % to %',v_alloc_start,v_alloc_end,v_start,v_end;
  end if;
  if (select duration_minutes from public.service_packages where id=v_package) <> 60 then
    raise exception 'Fixture package estimate must remain 60 minutes.';
  end if;

  insert into public.projects(id,project_ref,client_id,title,status)
  values(v_project_two,'REG-'||upper(substr(replace(v_project_two::text,'-',''),1,8)),null,'Regression overlapping booking at 10:00','quoted');
  insert into public.project_services(project_id,service_id,package_id,service_name_snapshot,package_name_snapshot,quoted_price_ngn,quantity)
  values(v_project_two,v_service,v_package,'Regression test photography','Regression test 60-minute package',10000,1);
  insert into public.event_segments(project_id,label,starts_at,ends_at,duration_pending,timezone,location_text)
  values(v_project_two,'Overlapping booking',v_start+interval '1 hour 49 minutes',v_end+interval '1 hour',false,'Africa/Lagos','Test location');
  insert into public.invoices(id,project_id,invoice_number,status,subtotal_ngn,total_ngn,deposit_required_ngn,lines_snapshot)
  values(v_invoice_two,v_project_two,'REG-'||upper(substr(replace(v_invoice_two::text,'-',''),1,8)),'issued',10000,10000,6000,'[]'::jsonb);
  insert into public.booking_requests(id,project_id,invoice_id,status,deposit_required_ngn)
  values(v_booking_two,v_project_two,v_invoice_two,'pending_request',6000);

  begin
    perform * from public.create_booking_hold_auto(null,v_project_two,v_invoice_two,6000);
  exception when sqlstate '23P01' then
    v_blocked := true;
  end;
  if not v_blocked then raise exception '10:00 overlapping booking was not blocked.'; end if;

  if not exists(select 1 from public.guest_booking_requests where id=v_guest and subject_is_minor
      and guardian_name='Test Guardian' and guardian_relationship='Parent' and guardian_confirmed) then
    raise exception 'Under-18 request did not persist true and guardian details.';
  end if;
  if not exists(select 1 from public.projects where id=v_project_one and subject_is_minor
      and guardian_name='Test Guardian' and guardian_relationship='Parent' and guardian_confirmed) then
    raise exception 'Converted project did not preserve minor and guardian details.';
  end if;
  raise notice 'PASS: full event plus one 150-minute post-shoot gap allocated, 10:00 overlap rejected, package estimate ignored for scheduling, under-18 guardian fields persisted.';
end
$$;

rollback;
