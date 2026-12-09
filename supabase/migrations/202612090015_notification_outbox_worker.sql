-- Claim outbox jobs safely across concurrent workers.
create or replace function public.claim_notification_outbox(p_limit integer default 50)
returns table(id uuid,recipient_user_id uuid,recipient_email text,channel text,template_key text,payload jsonb,attempts integer)
language plpgsql
security definer
set search_path = ''
as $$
begin
  return query
  with candidates as (
    select n.id
    from public.notification_outbox n
    where n.status in ('pending','failed') and n.next_attempt_at <= now()
    order by n.next_attempt_at,n.created_at
    for update skip locked
    limit greatest(1,least(p_limit,100))
  )
  update public.notification_outbox n
    set status='processing',attempts=n.attempts+1
  where n.id in (select candidates.id from candidates)
  returning n.id,n.recipient_user_id,n.recipient_email,n.channel,n.template_key,n.payload,n.attempts;
end;
$$;

create or replace function public.finish_notification_outbox(
  p_id uuid,
  p_status text,
  p_error text default null,
  p_retry_at timestamptz default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_status not in ('sent','failed','cancelled') then
    raise exception 'Invalid notification completion status.';
  end if;
  update public.notification_outbox
  set status=p_status,
      last_error=left(p_error,2000),
      sent_at=case when p_status='sent' then now() else sent_at end,
      next_attempt_at=coalesce(p_retry_at,next_attempt_at)
  where id=p_id and status='processing';
  return found;
end;
$$;

revoke all on function public.claim_notification_outbox(integer) from public,anon,authenticated;
revoke all on function public.finish_notification_outbox(uuid,text,text,timestamptz) from public,anon,authenticated;
grant execute on function public.claim_notification_outbox(integer) to service_role;
grant execute on function public.finish_notification_outbox(uuid,text,text,timestamptz) to service_role;
