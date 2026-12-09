-- Remove the legacy hold RPC introduced by the shared finance migration.
-- Stage 1 uses create_booking_hold_auto, which binds the hold to an issued invoice.
drop function if exists public.create_booking_hold(uuid, uuid, uuid[], numeric);
