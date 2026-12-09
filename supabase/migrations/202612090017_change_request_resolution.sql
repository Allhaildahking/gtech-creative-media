create or replace function public.resolve_client_change_request(
  p_request_id uuid,
  p_actor_id uuid,
  p_approved boolean,
  p_review_note text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request public.client_change_requests%rowtype;
  v_booking record;
begin
  select * into v_request from public.client_change_requests where id=p_request_id for update;
  if not found or v_request.status <> 'pending' then
    raise exception 'Change request not found or already reviewed.';
  end if;

  update public.client_change_requests
    set status=case when p_approved then 'approved' else 'rejected' end,
        reviewed_by=p_actor_id,reviewed_at=now(),review_note=left(coalesce(p_review_note,''),2000)
  where id=p_request_id;

  if p_approved and v_request.request_type='cancellation' then
    update public.projects set status='cancelled',updated_at=now() where id=v_request.project_id;
    for v_booking in
      select id,status from public.booking_requests
      where project_id=v_request.project_id and status not in ('completed','cancelled','rejected','expired')
      for update
    loop
      update public.booking_requests set status='cancelled',updated_at=now() where id=v_booking.id;
      update public.resource_allocations set released_at=now()
        where booking_request_id=v_booking.id and released_at is null;
      update public.booking_holds set released_at=now()
        where booking_request_id=v_booking.id and released_at is null;
      insert into public.booking_events(booking_request_id,from_status,to_status,actor_id,reason)
      values(v_booking.id,v_booking.status,'cancelled',p_actor_id,'Client cancellation approved by management.');
    end loop;
  end if;

  insert into public.audit_log(actor_id,action,entity_type,entity_id,after_data)
  values(p_actor_id,'client.change_request_reviewed','client_change_request',p_request_id,
    jsonb_build_object('approved',p_approved,'note',p_review_note));
  return true;
end;
$$;
revoke all on function public.resolve_client_change_request(uuid,uuid,boolean,text) from public,anon,authenticated;
grant execute on function public.resolve_client_change_request(uuid,uuid,boolean,text) to service_role;
