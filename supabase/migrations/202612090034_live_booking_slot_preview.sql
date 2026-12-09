-- Read-only, service-role-only availability suggestions for the public booking form.
-- Final availability remains authoritative only when create_booking_hold_auto creates a hold.
create or replace function public.preview_booking_slots(
  p_items jsonb,
  p_date date,
  p_duration_minutes integer,
  p_slot_interval_minutes integer default 30,
  p_open_time time default '08:00',
  p_close_time time default '20:00'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item record;
  v_req record;
  v_slot_time time;
  v_slot_start timestamptz;
  v_slot_end timestamptz;
  v_alloc_start timestamptz;
  v_alloc_end timestamptz;
  v_buffer_before integer := 0;
  v_buffer_after integer := 0;
  v_resource_id uuid;
  v_i integer;
  v_selected jsonb;
  v_available boolean;
  v_slots jsonb := '[]'::jsonb;
  v_checked integer := 0;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > 10
     or p_date is null or p_duration_minutes is null
     or p_duration_minutes < 15 or p_duration_minutes > 1440
     or p_slot_interval_minutes not between 15 and 120
     or p_close_time <= p_open_time then
    raise exception 'Invalid availability request.' using errcode = '22023';
  end if;

  for v_item in
    select item->>'serviceId' as service_id, (item->>'quantity')::integer as quantity
    from jsonb_array_elements(p_items) as entry(item)
  loop
    if v_item.service_id is null or v_item.quantity not between 1 and 100
       or not exists (
         select 1 from public.services s
         where s.id = v_item.service_id::uuid and s.is_published
       ) then
      raise exception 'A selected service is unavailable.' using errcode = '22023';
    end if;
    select greatest(v_buffer_before, s.setup_buffer_minutes),
           greatest(v_buffer_after, s.teardown_buffer_minutes)
      into v_buffer_before, v_buffer_after
    from public.services s where s.id = v_item.service_id::uuid;
  end loop;

  if exists (
    select 1
    from jsonb_array_elements(p_items) as entry(item)
    where not exists (
      select 1 from public.service_resource_requirements srr
      where srr.service_id = (entry.item->>'serviceId')::uuid and srr.is_required
    )
  ) then
    return jsonb_build_object(
      'available', false,
      'reason', 'GTECH is still configuring the staff and equipment requirements for one or more services.',
      'slots', '[]'::jsonb
    );
  end if;

  v_slot_time := p_open_time;
  while v_slot_time + make_interval(mins => p_duration_minutes) <= p_close_time loop
    v_slot_start := (p_date + v_slot_time) at time zone 'Africa/Lagos';
    v_slot_end := v_slot_start + make_interval(mins => p_duration_minutes);
    v_alloc_start := v_slot_start - make_interval(mins => v_buffer_before);
    v_alloc_end := v_slot_end + make_interval(mins => v_buffer_after);
    v_selected := '[]'::jsonb;
    v_available := v_slot_start >= now() + interval '10 minutes';
    v_checked := v_checked + 1;

    if v_available then
      for v_req in
        select srr.resource_kind, srr.skill,
               sum(srr.quantity * (entry.item->>'quantity')::integer)::integer as quantity
        from jsonb_array_elements(p_items) as entry(item)
        join public.service_resource_requirements srr
          on srr.service_id = (entry.item->>'serviceId')::uuid and srr.is_required
        group by srr.resource_kind, srr.skill
      loop
        for v_i in 1..v_req.quantity loop
          v_resource_id := null;
          select r.id into v_resource_id
          from public.resources r
          where r.is_active and r.kind = v_req.resource_kind
            and (v_req.skill is null or exists (
              select 1 from public.resource_skills rs
              where rs.resource_id = r.id and lower(rs.skill) = lower(v_req.skill)
            ))
            and not exists (
              select 1 from public.resource_allocations ra
              where ra.resource_id = r.id and ra.released_at is null
                and tstzrange(ra.starts_at, ra.ends_at, '[)') && tstzrange(v_alloc_start, v_alloc_end, '[)')
            )
            and not exists (
              select 1 from public.resource_availability_exceptions ex
              where ex.resource_id = r.id and ex.exception_type = 'unavailable'
                and tstzrange(ex.starts_at, ex.ends_at, '[)') && tstzrange(v_alloc_start, v_alloc_end, '[)')
            )
            and (
              (r.kind <> 'staff' and not exists (
                select 1 from public.resource_weekly_availability wa where wa.resource_id = r.id
              ))
              or exists (
                select 1 from public.resource_weekly_availability wa
                where wa.resource_id = r.id
                  and wa.day_of_week = extract(dow from (v_slot_start at time zone wa.timezone))::smallint
                  and (wa.valid_from is null or wa.valid_from <= (v_slot_start at time zone wa.timezone)::date)
                  and (wa.valid_until is null or wa.valid_until >= (v_slot_end at time zone wa.timezone)::date)
                  and wa.starts_at <= (v_slot_start at time zone wa.timezone)::time
                  and wa.ends_at >= (v_slot_end at time zone wa.timezone)::time
              )
            )
            and not exists (
              select 1 from jsonb_array_elements(v_selected) as selected(item)
              where item->>'resource_id' = r.id::text
                and tstzrange(
                  (item->>'starts_at')::timestamptz,
                  (item->>'ends_at')::timestamptz, '[)'
                ) && tstzrange(v_alloc_start, v_alloc_end, '[)')
            )
          order by (
            select count(*) from public.resource_allocations used
            where used.resource_id = r.id and used.released_at is null and used.ends_at > now()
          ), r.name
          limit 1;

          if v_resource_id is null then
            v_available := false;
            exit;
          end if;
          v_selected := v_selected || jsonb_build_array(jsonb_build_object(
            'resource_id', v_resource_id,
            'starts_at', v_alloc_start,
            'ends_at', v_alloc_end
          ));
        end loop;
        exit when not v_available;
      end loop;
    end if;

    if v_available then
      v_slots := v_slots || jsonb_build_array(to_char(v_slot_time, 'HH24:MI'));
    end if;
    v_slot_time := v_slot_time + make_interval(mins => p_slot_interval_minutes);
  end loop;

  return jsonb_build_object(
    'date', p_date,
    'timezone', 'Africa/Lagos',
    'duration_minutes', p_duration_minutes,
    'checked_at', now(),
    'checked_slots', v_checked,
    'available', jsonb_array_length(v_slots) > 0,
    'slots', v_slots,
    'reason', case when jsonb_array_length(v_slots) > 0 then null
      else 'No matching staff and equipment are available for the requested date and duration. You can still submit your preferred time for manual review.' end
  );
end;
$$;

revoke all on function public.preview_booking_slots(jsonb,date,integer,integer,time,time) from public, anon, authenticated;
grant execute on function public.preview_booking_slots(jsonb,date,integer,integer,time,time) to service_role;
