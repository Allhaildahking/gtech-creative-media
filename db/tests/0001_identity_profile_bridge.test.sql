-- Integration test for the Neon Auth profile bridge.
\set ON_ERROR_STOP on

insert into neon_auth."user" (id, name, email, "emailVerified")
values ('00000000-0000-4000-8000-000000000001', 'GTECH Test Client', 'gtech-test-client@example.invalid', false);

do $$
declare
  v_role public.app_role;
  v_name text;
begin
  select role, full_name into v_role, v_name
  from public.profiles
  where id = '00000000-0000-4000-8000-000000000001';

  if v_role is distinct from 'client'::public.app_role then
    raise exception 'New auth users must receive the least-privilege client role.';
  end if;
  if v_name is distinct from 'GTECH Test Client' then
    raise exception 'Profile name was not copied from Neon Auth.';
  end if;
end
$$;

-- The bridge must not overwrite an existing profile or elevate its role.
update public.profiles
set role = 'manager'
where id = '00000000-0000-4000-8000-000000000001';

update neon_auth."user"
set name = 'Changed Auth Name'
where id = '00000000-0000-4000-8000-000000000001';

do $$
declare
  v_role public.app_role;
  v_name text;
begin
  select role, full_name into v_role, v_name
  from public.profiles
  where id = '00000000-0000-4000-8000-000000000001';

  if v_role is distinct from 'manager'::public.app_role then
    raise exception 'Auth profile sync must not change application roles.';
  end if;
  if v_name is distinct from 'GTECH Test Client' then
    raise exception 'Auth profile sync must not silently overwrite the app profile.';
  end if;
end
$$;
