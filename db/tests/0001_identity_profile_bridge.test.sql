-- Integration test for least-privilege application profile creation.
\set ON_ERROR_STOP on

-- This mirrors the first verified-session bootstrap performed by the app.
insert into public.profiles (id, full_name)
values ('00000000-0000-4000-8000-000000000001', 'GTECH Test Client')
on conflict (id) do nothing;

do $$
declare
  v_role public.app_role;
  v_name text;
begin
  select role, full_name into v_role, v_name
  from public.profiles
  where id = '00000000-0000-4000-8000-000000000001';

  if v_role is distinct from 'client'::public.app_role then
    raise exception 'New application profiles must receive the least-privilege client role.';
  end if;
  if v_name is distinct from 'GTECH Test Client' then
    raise exception 'Profile name was not saved.';
  end if;
end
$$;

-- A repeated bootstrap must not overwrite existing profile data or elevate roles.
update public.profiles
set role = 'manager'
where id = '00000000-0000-4000-8000-000000000001';

insert into public.profiles (id, full_name)
values ('00000000-0000-4000-8000-000000000001', 'Changed Auth Name')
on conflict (id) do nothing;

do $$
declare
  v_role public.app_role;
  v_name text;
begin
  select role, full_name into v_role, v_name
  from public.profiles
  where id = '00000000-0000-4000-8000-000000000001';

  if v_role is distinct from 'manager'::public.app_role then
    raise exception 'Repeated profile bootstrap must not change application roles.';
  end if;
  if v_name is distinct from 'GTECH Test Client' then
    raise exception 'Repeated profile bootstrap must not silently overwrite the app profile.';
  end if;
end
$$;
