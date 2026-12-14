-- Verify the 150-minute post-shoot gap is enforced once at the shared slot.
begin;
do $$
declare
  v_resource uuid;
  v_project_a uuid := gen_random_uuid();
  v_project_b uuid := gen_random_uuid();
  v_booking_a uuid := gen_random_uuid();
  v_booking_b uuid := gen_random_uuid();
  v_segment_a uuid := gen_random_uuid();
  v_segment_b uuid := gen_random_uuid();
  v_rejected boolean := false;
begin
  select id into strict v_resource from public.resources
   where name='GTECH shoot slot' and is_active limit 1;
  insert into public.projects(id,project_ref,title,status)
   values(v_project_a,'GAP-TEST-A-'||substr(v_project_a::text,1,8),'Gap boundary A','enquiry'),
         (v_project_b,'GAP-TEST-B-'||substr(v_project_b::text,1,8),'Gap boundary B','enquiry');
  insert into public.booking_requests(id,project_id,status)
   values(v_booking_a,v_project_a,'pending_request'),
         (v_booking_b,v_project_b,'pending_request');
  insert into public.event_segments(id,project_id,label,starts_at,ends_at,location_text,duration_pending,buffer_after_minutes)
   values(v_segment_a,v_project_a,'Earlier shoot','2026-12-15 08:00:00+01','2026-12-15 11:00:00+01','Test location',false,150),
         (v_segment_b,v_project_b,'Later shoot','2026-12-15 13:29:00+01','2026-12-15 14:29:00+01','Test location',false,150);
  insert into public.resource_allocations(resource_id,event_segment_id,booking_request_id,allocation_kind,starts_at,ends_at)
   values(v_resource,v_segment_a,v_booking_a,'booking','2026-12-15 08:00:00+01','2026-12-15 13:30:00+01');
  begin
    insert into public.resource_allocations(resource_id,event_segment_id,booking_request_id,allocation_kind,starts_at,ends_at)
     values(v_resource,v_segment_b,v_booking_b,'booking','2026-12-15 13:29:00+01','2026-12-15 15:29:00+01');
  exception when exclusion_violation then
    v_rejected := true;
  end;
  if not v_rejected then raise exception '13:29 was incorrectly accepted; 150-minute gap is not enforced.'; end if;
  update public.event_segments set starts_at='2026-12-15 13:30:00+01',ends_at='2026-12-15 14:30:00+01' where id=v_segment_b;
  insert into public.resource_allocations(resource_id,event_segment_id,booking_request_id,allocation_kind,starts_at,ends_at)
   values(v_resource,v_segment_b,v_booking_b,'booking','2026-12-15 13:30:00+01','2026-12-15 17:00:00+01');
  if (select buffer_after_minutes from public.event_segments where id=v_segment_a) <> 150 then
    raise exception 'Post-shoot buffer was not stored as 150 minutes.';
  end if;
end $$;
rollback;
