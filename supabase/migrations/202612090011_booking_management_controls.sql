-- Management booking visibility and explicit rejection/release operation.
create policy "management_reads_booking_holds" on public.booking_holds
  for select to authenticated using (public.is_management_user());

create or replace function public.reject_booking_request(
  p_booking_request_id uuid,
  p_actor_id uuid,
  p_reason text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.booking_status;
begin
  select status into v_status
  from public.booking_requests
  where id = p_booking_request_id
  for update;
  if not found then raise exception 'Booking request not found.'; end if;
  if v_status in ('confirmed','in_progress','completed','cancelled','rejected') then
    raise exception 'This booking can no longer be rejected from its current state.';
  end if;

  update public.booking_requests
    set status = 'rejected', rejection_reason = left(coalesce(p_reason,'Not approved'),1000), updated_at = now()
  where id = p_booking_request_id;

  update public.resource_allocations
    set released_at = now()
  where booking_request_id = p_booking_request_id and released_at is null;

  update public.booking_holds
    set released_at = now()
  where booking_request_id = p_booking_request_id and released_at is null;

  insert into public.booking_events(booking_request_id,from_status,to_status,actor_id,reason)
  values(p_booking_request_id,v_status,'rejected',p_actor_id,left(coalesce(p_reason,'Not approved'),1000));

  insert into public.audit_log(actor_id,action,entity_type,entity_id,before_data,after_data)
  values(p_actor_id,'booking.rejected','booking_request',p_booking_request_id,
    jsonb_build_object('status',v_status),jsonb_build_object('status','rejected','reason',p_reason));
  return true;
end;
$$;

revoke all on function public.reject_booking_request(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.reject_booking_request(uuid,uuid,text) to service_role;
