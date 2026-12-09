-- Expire only unpaid holds. A fully verified deposit moves the request to
-- deposit_verified_pending_approval, preserving allocations until management decides.
create or replace function public.expire_booking_holds(p_batch_size integer default 100)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking record;
  v_count integer := 0;
begin
  for v_booking in
    select h.booking_request_id,b.status,p.client_email,p.project_ref
    from public.booking_holds h
    join public.booking_requests b on b.id=h.booking_request_id
    join public.projects p on p.id=b.project_id
    where h.released_at is null
      and h.expires_at <= now()
      and b.status in ('slot_held','deposit_pending')
    order by h.expires_at
    for update of h,b skip locked
    limit greatest(1,least(p_batch_size,500))
  loop
    update public.resource_allocations
      set released_at=now()
    where booking_request_id=v_booking.booking_request_id and released_at is null;

    update public.booking_holds
      set released_at=now()
    where booking_request_id=v_booking.booking_request_id and released_at is null;

    update public.booking_requests
      set status='expired',updated_at=now()
    where id=v_booking.booking_request_id;

    insert into public.booking_events(booking_request_id,from_status,to_status,reason)
    values(v_booking.booking_request_id,v_booking.status,'expired','The 15-minute deposit hold expired before the required deposit was verified.');

    if v_booking.client_email is not null then
      insert into public.notification_outbox(recipient_email,template_key,payload)
      values(v_booking.client_email,'booking_hold_expired',
        jsonb_build_object('title','Your GTECH booking hold expired','message','The 15-minute hold for project '||v_booking.project_ref||' expired before the required deposit was verified. Contact GTECH to recheck availability.'));
    end if;

    v_count:=v_count+1;
  end loop;
  return v_count;
end;
$$;

revoke all on function public.expire_booking_holds(integer) from public,anon,authenticated;
grant execute on function public.expire_booking_holds(integer) to service_role;
