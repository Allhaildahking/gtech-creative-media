-- GTECH Stage 1 transactional booking, payment ledger, quote snapshots and delivery records.
-- Requires the initial_stage1_foundation migration.
create extension if not exists pgcrypto;

alter table public.event_segments
  add column if not exists buffer_before_minutes integer not null default 0 check (buffer_before_minutes >= 0),
  add column if not exists buffer_after_minutes integer not null default 0 check (buffer_after_minutes >= 0);

create table public.project_quotes (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete restrict,
  quote_number text not null unique,
  status text not null default 'draft' check (status in ('draft','sent','accepted','rejected','expired','superseded')),
  currency char(3) not null default 'NGN' check (currency = 'NGN'),
  subtotal_ngn numeric(12,2) not null check (subtotal_ngn >= 0),
  discount_ngn numeric(12,2) not null default 0 check (discount_ngn >= 0),
  tax_ngn numeric(12,2) not null default 0 check (tax_ngn >= 0),
  total_ngn numeric(12,2) not null check (total_ngn >= 0),
  deposit_percent numeric(5,2) not null default 60 check (deposit_percent between 0 and 100),
  expires_at timestamptz,
  terms_snapshot text not null default '',
  lines_snapshot jsonb not null check (jsonb_typeof(lines_snapshot) = 'array'),
  created_by uuid references public.profiles(id) on delete set null,
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);
create index project_quotes_project_idx on public.project_quotes(project_id, created_at desc);

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete restrict,
  quote_id uuid references public.project_quotes(id) on delete set null,
  invoice_number text not null unique,
  status text not null default 'issued' check (status in ('draft','issued','part_paid','paid','void','overdue')),
  currency char(3) not null default 'NGN' check (currency = 'NGN'),
  subtotal_ngn numeric(12,2) not null check (subtotal_ngn >= 0),
  discount_ngn numeric(12,2) not null default 0 check (discount_ngn >= 0),
  tax_ngn numeric(12,2) not null default 0 check (tax_ngn >= 0),
  total_ngn numeric(12,2) not null check (total_ngn >= 0),
  deposit_required_ngn numeric(12,2) not null check (deposit_required_ngn >= 0),
  due_at timestamptz,
  lines_snapshot jsonb not null check (jsonb_typeof(lines_snapshot) = 'array'),
  business_details_snapshot jsonb not null default '{}'::jsonb,
  issued_at timestamptz,
  created_at timestamptz not null default now()
);
create index invoices_project_idx on public.invoices(project_id, created_at desc);

create table public.payment_transactions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete restrict,
  invoice_id uuid references public.invoices(id) on delete set null,
  provider text not null check (provider in ('bank_transfer','cash','flutterwave','korapay','other')),
  provider_reference text,
  amount_ngn numeric(12,2) not null check (amount_ngn > 0),
  status text not null default 'pending' check (status in ('pending','succeeded','failed','reversed','refund_pending','refunded','unmatched')),
  is_manual boolean not null default false,
  proof_object_key text,
  verified_by uuid references public.profiles(id) on delete set null,
  verified_at timestamptz,
  provider_payload jsonb not null default '{}'::jsonb,
  received_at timestamptz,
  created_at timestamptz not null default now(),
  unique(provider, provider_reference)
);
create index payment_transactions_project_idx on public.payment_transactions(project_id, created_at desc);
create index payment_transactions_status_idx on public.payment_transactions(status, created_at);

create table public.payment_allocations (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payment_transactions(id) on delete restrict,
  invoice_id uuid not null references public.invoices(id) on delete restrict,
  amount_ngn numeric(12,2) not null check (amount_ngn > 0),
  created_at timestamptz not null default now()
);
create index payment_allocations_invoice_idx on public.payment_allocations(invoice_id);

create table public.refund_records (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payment_transactions(id) on delete restrict,
  amount_ngn numeric(12,2) not null check (amount_ngn > 0),
  provider_reference text,
  status text not null default 'pending' check (status in ('pending','succeeded','failed','external_recorded')),
  reason text not null,
  approved_by uuid references public.profiles(id) on delete set null,
  proof_object_key text,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create table public.project_tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  title text not null,
  description text not null default '',
  status text not null default 'pending' check (status in ('pending','in_progress','under_review','completed','on_hold')),
  assigned_to uuid references public.staff_profiles(user_id) on delete set null,
  due_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index project_tasks_project_idx on public.project_tasks(project_id, status);
create index project_tasks_assignee_idx on public.project_tasks(assigned_to, status);

create table public.project_deliveries (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  title text not null,
  storage_bucket text not null default 'client-deliveries',
  storage_prefix text not null,
  available_at timestamptz,
  expires_at timestamptz,
  download_enabled boolean not null default false,
  password_hash text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique(storage_bucket, storage_prefix)
);
create index project_deliveries_project_idx on public.project_deliveries(project_id);

create table public.client_reviews (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null unique references public.projects(id) on delete restrict,
  client_id uuid not null references public.profiles(id) on delete restrict,
  rating smallint not null check (rating between 1 and 5),
  review_text text not null default '',
  status text not null default 'pending' check (status in ('pending','approved','rejected','hidden')),
  public_response text,
  moderated_by uuid references public.profiles(id) on delete set null,
  moderated_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  before_data jsonb,
  after_data jsonb,
  request_id text,
  created_at timestamptz not null default now()
);
create index audit_log_entity_idx on public.audit_log(entity_type, entity_id, created_at desc);

-- Internal/financial tables are not directly readable by clients.
alter table public.project_quotes enable row level security;
alter table public.invoices enable row level security;
alter table public.payment_transactions enable row level security;
alter table public.payment_allocations enable row level security;
alter table public.refund_records enable row level security;
alter table public.project_tasks enable row level security;
alter table public.project_deliveries enable row level security;
alter table public.client_reviews enable row level security;
alter table public.audit_log enable row level security;

create policy "clients_read_own_quotes" on public.project_quotes
  for select to authenticated using (
    exists(select 1 from public.projects p where p.id = project_id and p.client_id = (select auth.uid()))
  );
create policy "clients_read_own_invoices" on public.invoices
  for select to authenticated using (
    exists(select 1 from public.projects p where p.id = project_id and p.client_id = (select auth.uid()))
  );
create policy "clients_read_own_payment_records" on public.payment_transactions
  for select to authenticated using (
    exists(select 1 from public.projects p where p.id = project_id and p.client_id = (select auth.uid()))
  );
create policy "clients_read_own_deliveries" on public.project_deliveries
  for select to authenticated using (
    download_enabled and (expires_at is null or expires_at > now())
    and exists(select 1 from public.projects p where p.id = project_id and p.client_id = (select auth.uid()))
  );
create policy "clients_read_own_reviews" on public.client_reviews
  for select to authenticated using (client_id = (select auth.uid()));

-- Service-role-only functions: the application server authenticates the caller,
-- checks permissions, and passes the authenticated client id. No client can invoke
-- a privileged booking mutation directly with the anon/authenticated key.
create or replace function public.create_booking_hold(
  p_client_id uuid,
  p_project_id uuid,
  p_resource_ids uuid[],
  p_deposit_required_ngn numeric
)
returns table(booking_request_id uuid, hold_expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking_id uuid := gen_random_uuid();
  v_expiry timestamptz := now() + interval '15 minutes';
  v_segment record;
  v_resource uuid;
  v_count integer;
begin
  if p_client_id is null or p_project_id is null then
    raise exception 'Client and project are required.' using errcode = '22004';
  end if;
  if p_deposit_required_ngn is null or p_deposit_required_ngn <= 0 then
    raise exception 'A positive approved deposit amount is required.' using errcode = '22023';
  end if;
  if coalesce(array_length(p_resource_ids, 1), 0) = 0 then
    raise exception 'At least one required staff/equipment resource must be assigned.' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_project_id::text, 0));

  if not exists (
    select 1 from public.projects p
    where p.id = p_project_id and p.client_id = p_client_id
  ) then
    raise exception 'Project does not belong to this client.' using errcode = '42501';
  end if;

  select count(*) into v_count from public.event_segments es where es.project_id = p_project_id;
  if v_count = 0 then
    raise exception 'At least one event segment is required.' using errcode = '22023';
  end if;

  if exists (
    select 1 from unnest(p_resource_ids) rid
    left join public.resources r on r.id = rid and r.is_active
    where r.id is null
  ) then
    raise exception 'One or more selected resources are unavailable.' using errcode = '22023';
  end if;

  if (select count(distinct rid) from unnest(p_resource_ids) rid)
     <> coalesce(array_length(p_resource_ids, 1), 0) then
    raise exception 'Duplicate resource assignments are not allowed.' using errcode = '22023';
  end if;

  insert into public.booking_requests(id, project_id, status, deposit_due_at, deposit_required_ngn)
  values(v_booking_id, p_project_id, 'slot_held', v_expiry, p_deposit_required_ngn);

  insert into public.booking_holds(booking_request_id, expires_at)
  values(v_booking_id, v_expiry);

  for v_segment in
    select es.* from public.event_segments es where es.project_id = p_project_id
  loop
    foreach v_resource in array p_resource_ids loop
      insert into public.resource_allocations(
        resource_id, event_segment_id, booking_request_id, allocation_kind,
        starts_at, ends_at
      ) values (
        v_resource, v_segment.id, v_booking_id, 'hold',
        v_segment.starts_at - make_interval(mins => v_segment.buffer_before_minutes),
        v_segment.ends_at + make_interval(mins => v_segment.buffer_after_minutes)
      );
    end loop;
  end loop;

  return query select v_booking_id, v_expiry;
exception
  when exclusion_violation then
    raise exception 'One or more required resources have just been booked. Refresh availability and try another time.'
      using errcode = '23P01';
end;
$$;

create or replace function public.expire_booking_holds(p_batch_size integer default 100)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer := 0;
begin
  with expired as (
    select h.booking_request_id
    from public.booking_holds h
    join public.booking_requests b on b.id = h.booking_request_id
    where h.released_at is null
      and h.expires_at <= now()
      and b.status in ('slot_held','deposit_pending')
    order by h.expires_at
    for update of h skip locked
    limit greatest(1, least(p_batch_size, 500))
  ),
  release_allocations as (
    update public.resource_allocations ra
      set released_at = now()
    where ra.booking_request_id in (select booking_request_id from expired)
      and ra.released_at is null
    returning ra.booking_request_id
  ),
  release_holds as (
    update public.booking_holds h
      set released_at = now()
    where h.booking_request_id in (select booking_request_id from expired)
      and h.released_at is null
    returning h.booking_request_id
  ),
  expire_requests as (
    update public.booking_requests b
      set status = 'expired', updated_at = now()
    where b.id in (select booking_request_id from expired)
    returning b.id
  )
  select count(*) into v_count from expire_requests;
  return v_count;
end;
$$;

create or replace function public.confirm_booking_after_deposit(
  p_booking_request_id uuid,
  p_approved_by uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project_id uuid;
  v_required numeric(12,2);
  v_paid numeric(12,2);
  v_status public.booking_status;
begin
  select b.project_id, b.deposit_required_ngn, b.status
    into v_project_id, v_required, v_status
  from public.booking_requests b
  where b.id = p_booking_request_id
  for update;

  if v_project_id is null then raise exception 'Booking request not found.'; end if;
  if v_status not in ('deposit_verified_pending_approval','deposit_pending','slot_held') then
    raise exception 'Booking is not awaiting deposit/approval.';
  end if;

  select coalesce(sum(pa.amount_ngn),0) into v_paid
  from public.payment_allocations pa
  join public.payment_transactions pt on pt.id = pa.payment_id
  join public.invoices i on i.id = pa.invoice_id
  where i.project_id = v_project_id
    and pt.project_id = v_project_id
    and pt.status = 'succeeded'
    and i.deposit_required_ngn > 0;

  if v_required <= 0 or v_paid < v_required then
    raise exception 'Verified deposit has not been received in full.';
  end if;

  update public.booking_requests
    set status = 'confirmed', approved_by = p_approved_by,
        approved_at = now(), updated_at = now()
  where id = p_booking_request_id;

  update public.resource_allocations
    set allocation_kind = 'booking'
  where booking_request_id = p_booking_request_id and released_at is null;

  update public.booking_holds
    set released_at = now()
  where booking_request_id = p_booking_request_id and released_at is null;

  insert into public.booking_events(booking_request_id, from_status, to_status, actor_id, reason)
  values(p_booking_request_id, v_status, 'confirmed', p_approved_by, 'Deposit verified and approved by management.');

  return true;
end;
$$;

revoke all on function public.create_booking_hold(uuid, uuid, uuid[], numeric) from public, anon, authenticated;
revoke all on function public.expire_booking_holds(integer) from public, anon, authenticated;
revoke all on function public.confirm_booking_after_deposit(uuid, uuid) from public, anon, authenticated;
grant execute on function public.create_booking_hold(uuid, uuid, uuid[], numeric) to service_role;
grant execute on function public.expire_booking_holds(integer) to service_role;
grant execute on function public.confirm_booking_after_deposit(uuid, uuid) to service_role;

-- Tables with financial, operational or internal information deliberately have no
-- client insert/update/delete policy. Mutations must go through authenticated server
-- actions and audited management operations.
