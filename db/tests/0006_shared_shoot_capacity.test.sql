begin;
do $$
declare
  v_slot uuid;
  v_photo uuid;
  v_video uuid;
  v_p1 uuid := gen_random_uuid();
  v_p2 uuid := gen_random_uuid();
  v_i1 uuid := gen_random_uuid();
  v_i2 uuid := gen_random_uuid();
  v_b1 uuid;
  v_available jsonb;
  v_slot_allocations integer;
  v_start timestamptz := (date_trunc('day', now() at time zone 'Africa/Lagos') + interval '7 days 8 hours 11 minutes') at time zone 'Africa/Lagos';
  v_end timestamptz;
  v_a_start timestamptz;
  v_a_end timestamptz;
  v_blocked boolean := false;
begin
  v_end := v_start + interval '2 hours 49 minutes';
  select id into strict v_slot from public.resources
   where name='GTECH shoot slot' and kind='other'::public.resource_kind and is_active;
  select id into strict v_photo from public.services where slug='photography';
  select id into strict v_video from public.services where slug='videography';

  if (select count(*) from public.services where is_published and default_duration_minutes=300 and duration_is_configured) <> 6 then
    raise exception 'All six services must have a configured five-hour default estimate.';
  end if;
  if (select count(*) from public.service_resource_requirements
      where service_id in (select id from public.services where is_published)
        and resource_kind='other'::public.resource_kind and quantity=1 and is_required) <> 6 then
    raise exception 'Every published service must require the shared capacity-one shoot slot.';
  end if;
  if (select count(*) from public.resources where name='GTECH shoot slot' and kind='other'::public.resource_kind and is_active) <> 1 then
    raise exception 'Exactly one active shared shoot slot must exist.';
  end if;

  insert into public.projects(id,project_ref,client_id,title,status)
  values(v_p1,'SLOT-TEST-'||upper(substr(replace(v_p1::text,'-',''),1,8)),null,'TEST shared slot 08:11-11:00','quoted'),
        (v_p2,'SLOT-TEST-'||upper(substr(replace(v_p2::text,'-',''),1,8)),null,'TEST cross-service overlap at 10:00','quoted');
  insert into public.project_services(project_id,service_id,service_name_snapshot,quoted_price_ngn,quantity)
  values(v_p1,v_photo,'Photography',10000,2),(v_p1,v_video,'Videography',10000,3),
        (v_p2,v_video,'Videography',10000,1);
  insert into public.event_segments(project_id,label,starts_at,ends_at,duration_pending,timezone,location_text)
  values(v_p1,'TEST shoot',v_start,v_end,false,'Africa/Lagos','TEST only'),
        (v_p2,'TEST overlapping shoot',v_start+interval '1 hour 49 minutes',v_end+interval '1 hour',false,'Africa/Lagos','TEST only');
  insert into public.invoices(id,project_id,invoice_number,status,subtotal_ngn,total_ngn,deposit_required_ngn,lines_snapshot)
  values(v_i1,v_p1,'SLOT-INV-'||upper(substr(replace(v_i1::text,'-',''),1,8)),'issued',10000,10000,6000,'[]'::jsonb),
        (v_i2,v_p2,'SLOT-INV-'||upper(substr(replace(v_i2::text,'-',''),1,8)),'issued',10000,10000,6000,'[]'::jsonb);

  select public.preview_booking_slots(
    jsonb_build_array(
      jsonb_build_object('serviceId',v_photo,'quantity',2),
      jsonb_build_object('serviceId',v_video,'quantity',3)
    ),
    (v_start at time zone 'Africa/Lagos')::date,
    169,30,'00:00','23:59'
  ) into v_available;
  if coalesce((v_available->>'available')::boolean,false) is not true
     or jsonb_array_length(coalesce(v_available->'slots','[]'::jsonb))=0 then
    raise exception 'Availability must accept two services with quantities 2 and 3 using one shared shoot slot: %',v_available;
  end if;

  select booking_request_id into v_b1 from public.create_booking_hold_auto(null,v_p1,v_i1,6000);
  select count(*) into v_slot_allocations from public.resource_allocations
   where booking_request_id=v_b1 and resource_id=v_slot and released_at is null;
  if v_slot_allocations <> 1 then
    raise exception 'A combined shoot with service quantities 2 and 3 must reserve the shared shoot slot once, found % allocations.',v_slot_allocations;
  end if;
  select starts_at,ends_at into v_a_start,v_a_end from public.resource_allocations
   where booking_request_id=v_b1 and resource_id=v_slot and released_at is null;
  if v_a_start<>v_start or v_a_end<>v_end + interval '150 minutes' then
    raise exception 'Actual event window plus one 150-minute post-shoot gap was not allocated: % - %',v_a_start,v_a_end;
  end if;

  begin
    perform * from public.create_booking_hold_auto(null,v_p2,v_i2,6000);
  exception when sqlstate '23P01' then
    v_blocked := true;
  end;
  if not v_blocked then raise exception '10:00 cross-service overlap was not rejected.'; end if;
end
$$;
rollback;
