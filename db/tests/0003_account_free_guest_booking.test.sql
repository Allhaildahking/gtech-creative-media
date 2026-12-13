begin;

do $$
declare
  v_service uuid := gen_random_uuid();
  v_resource uuid := gen_random_uuid();
  v_project_one uuid := gen_random_uuid();
  v_project_two uuid := gen_random_uuid();
  v_invoice_one uuid := gen_random_uuid();
  v_invoice_two uuid := gen_random_uuid();
  v_booking_one uuid;
  v_booking_two uuid;
  v_expiry timestamptz;
  v_start timestamptz := now() + interval '3 days';
begin
  if (select is_nullable from information_schema.columns
      where table_schema='public' and table_name='projects' and column_name='client_id') <> 'YES' then
    raise exception 'Guest projects must allow a null client_id.';
  end if;
  if not exists (select 1 from information_schema.columns
      where table_schema='public' and table_name='guest_booking_requests' and column_name='access_token_hash')
     or not exists (select 1 from information_schema.columns
      where table_schema='public' and table_name='guest_booking_requests' and column_name='access_token_expires_at') then
    raise exception 'Guest booking access-token columns are missing.';
  end if;

  insert into public.services(id,name,slug,description,starting_price_ngn,default_duration_minutes,is_published)
  values(v_service,'Guest test service','guest-test-'||replace(v_service::text,'-',''),'test',10000,60,true);
  insert into public.service_resource_requirements(service_id,resource_kind,quantity,is_required)
  values(v_service,'equipment',1,true);
  insert into public.resources(id,kind,name)
  values(v_resource,'equipment','Guest booking test resource');

  insert into public.projects(id,project_ref,client_id,title,client_email,client_phone)
  values
    (v_project_one,'GUEST-TEST-'||upper(substr(replace(v_project_one::text,'-',''),1,8)),null,'Guest project one','guest-one@example.invalid','08000000001'),
    (v_project_two,'GUEST-TEST-'||upper(substr(replace(v_project_two::text,'-',''),1,8)),null,'Guest project two','guest-two@example.invalid','08000000002');

  insert into public.project_services(project_id,service_id,service_name_snapshot,quoted_price_ngn,quantity)
  values
    (v_project_one,v_service,'Guest test service',10000,1),
    (v_project_two,v_service,'Guest test service',10000,1);

  insert into public.event_segments(project_id,label,starts_at,ends_at,duration_pending,timezone,location_text)
  values
    (v_project_one,'Guest event',v_start,v_start+interval '1 hour',false,'Africa/Lagos','Test venue'),
    (v_project_two,'Guest event',v_start,v_start+interval '1 hour',false,'Africa/Lagos','Test venue');

  insert into public.invoices(id,project_id,invoice_number,status,subtotal_ngn,total_ngn,deposit_required_ngn,lines_snapshot)
  values
    (v_invoice_one,v_project_one,'GUEST-INV-'||upper(substr(replace(v_invoice_one::text,'-',''),1,8)),'issued',10000,10000,6000,'[]'::jsonb),
    (v_invoice_two,v_project_two,'GUEST-INV-'||upper(substr(replace(v_invoice_two::text,'-',''),1,8)),'issued',10000,10000,6000,'[]'::jsonb);

  select booking_request_id,hold_expires_at into v_booking_one,v_expiry
  from public.create_booking_hold_auto(null,v_project_one,v_invoice_one,6000);
  if v_booking_one is null or v_expiry < now()+interval '14 minutes' or v_expiry > now()+interval '16 minutes' then
    raise exception 'Guest booking did not receive the expected 15-minute resource hold.';
  end if;

  begin
    perform * from public.create_booking_hold_auto(null,v_project_two,v_invoice_two,6000);
    raise exception 'Overlapping guest booking unexpectedly acquired the same resource.';
  exception when sqlstate '23P01' then
    null;
  end;

  update public.booking_holds
     set created_at=now()-interval '2 hours',expires_at=now()-interval '1 second'
   where booking_request_id=v_booking_one;
  select booking_request_id into v_booking_two
  from public.create_booking_hold_auto(null,v_project_two,v_invoice_two,6000);
  if v_booking_two is null then raise exception 'Second guest booking did not acquire the released resource.'; end if;
  if (select status from public.booking_requests where id=v_booking_one) <> 'expired' then
    raise exception 'Expired guest hold was not marked expired during the next booking transaction.';
  end if;
  if exists(select 1 from public.resource_allocations where booking_request_id=v_booking_one and released_at is null) then
    raise exception 'Expired guest hold still owns a resource allocation.';
  end if;
  if not exists(select 1 from public.resource_allocations where booking_request_id=v_booking_two and released_at is null) then
    raise exception 'New guest booking is missing its resource allocation.';
  end if;
end
$$;

rollback;
