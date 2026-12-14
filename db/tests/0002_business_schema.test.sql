\set ON_ERROR_STOP on

do $$
declare
  required_tables text[] := array[
    'profiles','service_categories','services','service_packages','service_addons',
    'staff_profiles','staff_skills','resources','resource_skills','projects',
    'project_services','event_segments','booking_requests','booking_holds',
    'resource_allocations','booking_events','project_quotes','invoices',
    'payment_transactions','payment_allocations','refund_records','project_tasks',
    'project_deliveries','client_reviews','audit_log','resource_weekly_availability',
    'resource_availability_exceptions','staff_leave_requests','payment_webhook_events',
    'notification_outbox','service_resource_requirements','enquiries','service_price_history',
    'media_consents','client_change_requests','project_complaints','payment_receipts',
    'business_expenses','portfolio_items','booking_waitlist','guest_booking_requests'
  ];
  missing text[];
begin
  select array_agg(t) into missing
  from unnest(required_tables) as t
  where to_regclass('public.' || t) is null;

  if missing is not null then
    raise exception 'Neon business schema is incomplete; missing tables: %', array_to_string(missing, ', ');
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.resource_allocations'::regclass
      and conname = 'resource_allocations_no_overlap'
      and contype = 'x'
  ) then
    raise exception 'Resource allocation exclusion constraint is missing.';
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='project_deliveries'
      and column_name='storage_prefix'
  ) then
    raise exception 'Project delivery storage metadata is missing.';
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='media_consents'
      and column_name='guardian_confirmed'
  ) then
    raise exception 'Guardian consent controls are missing.';
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='project_deliveries'
      and column_name='preview_object_key'
  ) then
    raise exception 'Separate private gallery previews are missing.';
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='projects'
      and column_name='client_email'
  ) then
    raise exception 'Project contact snapshots are missing.';
  end if;

  if to_regprocedure('public.create_booking_hold_auto(uuid,uuid,uuid,numeric)') is null then
    raise exception 'Atomic resource-aware booking hold function is missing.';
  end if;
  if to_regprocedure('public.record_manual_payment(uuid,uuid,numeric,text,text)') is null
     or to_regprocedure('public.verify_pending_payment(uuid,uuid,boolean)') is null then
    raise exception 'Atomic finance operations are missing.';
  end if;
  if to_regprocedure('public.preview_booking_slots(jsonb,date,integer,integer,time,time)') is null then
    raise exception 'Live booking slot preview function is missing.';
  end if;
end
$$;
