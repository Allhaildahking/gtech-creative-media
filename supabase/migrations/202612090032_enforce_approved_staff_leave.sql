alter table public.resource_allocations
  add column staff_leave_request_id uuid unique
  references public.staff_leave_requests(id) on delete cascade;

create or replace function public.sync_approved_staff_leave_allocation()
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
  where sp.user_id = new.staff_user_id;

  if new.status = 'approved' and v_resource_id is null then
    raise exception 'Staff scheduling resource is not configured.' using errcode = '22023';
  end if;

  if new.status = 'approved' and v_resource_id is not null then
    insert into public.resource_allocations(
      resource_id,allocation_kind,starts_at,ends_at,label,staff_leave_request_id
    ) values (
      v_resource_id,'manual_block',new.starts_at,new.ends_at,
      'Approved staff leave' || case when coalesce(new.reason,'')='' then '' else ': ' || new.reason end,
      new.id
    )
    on conflict (staff_leave_request_id) do update
      set resource_id=excluded.resource_id,
          starts_at=excluded.starts_at,
          ends_at=excluded.ends_at,
          label=excluded.label,
          released_at=null;
  else
    update public.resource_allocations
      set released_at=coalesce(released_at,now())
    where staff_leave_request_id=new.id and released_at is null;
  end if;
  return new;
end;
$$;

create trigger staff_leave_syncs_resource_block
  after insert or update of status,starts_at,ends_at on public.staff_leave_requests
  for each row execute procedure public.sync_approved_staff_leave_allocation();
