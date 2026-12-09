create or replace function public.preview_booking_availability(
  p_client_id uuid,
  p_project_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_segment record;
  v_req record;
  v_resource_id uuid;
  v_i integer;
  v_selected jsonb := '[]'::jsonb;
  v_alloc_start timestamptz;
  v_alloc_end timestamptz;
begin
  if p_client_id is null or p_project_id is null or not exists (
    select 1 from public.projects p where p.id=p_project_id and p.client_id=p_client_id
  ) then
    raise exception 'Project does not belong to this client.' using errcode = '42501';
  end if;

  if not exists(select 1 from public.event_segments es where es.project_id=p_project_id) then
    return jsonb_build_object('available',false,'reason','An event schedule is required before availability can be checked.');
  end if;
  if not exists(select 1 from public.project_services ps where ps.project_id=p_project_id) then
    return jsonb_build_object('available',false,'reason','At least one service is required before availability can be checked.');
  end if;
  if exists (
    select 1 from public.project_services ps
    where ps.project_id=p_project_id
      and not exists (
        select 1 from public.service_resource_requirements srr
        where srr.service_id=ps.service_id and srr.is_required
      )
  ) then
    return jsonb_build_object('available',false,'reason','GTECH is still configuring the staff and equipment requirements for this service.');
  end if;

  for v_segment in
    select es.* from public.event_segments es where es.project_id=p_project_id order by es.starts_at
  loop
    v_alloc_start := v_segment.starts_at - make_interval(mins => v_segment.buffer_before_minutes);
    v_alloc_end := v_segment.ends_at + make_interval(mins => v_segment.buffer_after_minutes);

    for v_req in
      select srr.resource_kind,srr.skill,sum(srr.quantity*ps.quantity)::integer as quantity
      from public.project_services ps
      join public.service_resource_requirements srr on srr.service_id=ps.service_id and srr.is_required
      where ps.project_id=p_project_id
      group by srr.resource_kind,srr.skill
    loop
      for v_i in 1..v_req.quantity loop
        v_resource_id := null;
        select r.id into v_resource_id
        from public.resources r
        where r.is_active and r.kind=v_req.resource_kind
          and (v_req.skill is null or exists (
            select 1 from public.resource_skills rs
            where rs.resource_id=r.id and lower(rs.skill)=lower(v_req.skill)
          ))
          and not exists (
            select 1 from public.resource_allocations ra
            where ra.resource_id=r.id and ra.released_at is null
              and tstzrange(ra.starts_at,ra.ends_at,'[)') && tstzrange(v_alloc_start,v_alloc_end,'[)')
          )
          and not exists (
            select 1 from public.resource_availability_exceptions ex
            where ex.resource_id=r.id and ex.exception_type='unavailable'
              and tstzrange(ex.starts_at,ex.ends_at,'[)') && tstzrange(v_alloc_start,v_alloc_end,'[)')
          )
          and (
            (r.kind<>'staff' and not exists(select 1 from public.resource_weekly_availability wa where wa.resource_id=r.id))
            or exists (
              select 1 from public.resource_weekly_availability wa
              where wa.resource_id=r.id
                and wa.day_of_week=extract(dow from (v_segment.starts_at at time zone wa.timezone))::smallint
                and (wa.valid_from is null or wa.valid_from <= (v_segment.starts_at at time zone wa.timezone)::date)
                and (wa.valid_until is null or wa.valid_until >= (v_segment.ends_at at time zone wa.timezone)::date)
                and wa.starts_at <= (v_segment.starts_at at time zone wa.timezone)::time
                and wa.ends_at >= (v_segment.ends_at at time zone wa.timezone)::time
            )
          )
          and not exists (
            select 1 from jsonb_array_elements(v_selected) selected
            where selected->>'resource_id'=r.id::text
              and tstzrange((selected->>'starts_at')::timestamptz,(selected->>'ends_at')::timestamptz,'[)')
                  && tstzrange(v_alloc_start,v_alloc_end,'[)')
          )
        order by (
          select count(*) from public.resource_allocations used
          where used.resource_id=r.id and used.released_at is null and used.ends_at>now()
        ),r.name
        limit 1;

        if v_resource_id is null then
          return jsonb_build_object(
            'available',false,
            'reason','A required resource is unavailable for one or more requested time windows.',
            'resource_kind',v_req.resource_kind,
            'skill',v_req.skill,
            'event_segment',v_segment.label
          );
        end if;

        v_selected := v_selected || jsonb_build_array(jsonb_build_object(
          'resource_id',v_resource_id,'starts_at',v_alloc_start,'ends_at',v_alloc_end
        ));
      end loop;
    end loop;
  end loop;

  return jsonb_build_object(
    'available',true,
    'checked_at',now(),
    'message','The requested windows currently appear to have the required resources. Final availability is rechecked atomically when the client accepts the quote.'
  );
end;
$$;

revoke all on function public.preview_booking_availability(uuid,uuid) from public,anon,authenticated;
grant execute on function public.preview_booking_availability(uuid,uuid) to service_role;
