-- Confirmed GTECH operating rule: one 150-minute recovery gap after each shoot.
-- The gap is applied once, after the event segment, never on both sides.
begin;
alter table public.event_segments
  alter column buffer_after_minutes set default 150;
update public.event_segments
   set buffer_after_minutes=150
 where ends_at>now() and buffer_after_minutes=0;
update public.services
   set teardown_buffer_minutes=150,updated_at=now()
 where is_published;
commit;
