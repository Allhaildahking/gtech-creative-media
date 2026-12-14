import { NextResponse } from "next/server";
import { z } from "zod";

import { getNeonAdminContext } from "@/lib/auth/neon-context";
import { withTransaction } from "@/lib/db/pool";

const schema = z.object({
  startsAt: z.string().datetime({ offset: true }),
  endsAt: z.string().datetime({ offset: true }),
  location: z.string().trim().min(3).max(300),
  label: z.string().trim().min(2).max(120),
  bufferAfterMinutes: z.number().int().min(0).max(720),
}).strict();

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const context = await getNeonAdminContext();
  if (!context) return NextResponse.json({ error: "Director/manager access required." }, { status: 403 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Invalid event segment." }, { status: 400 });

  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success || new Date(parsed.data.endsAt) <= new Date(parsed.data.startsAt)) {
    return NextResponse.json({ error: "Choose a valid event time range." }, { status: 400 });
  }

  try {
    await withTransaction(async (client) => {
      const segment = await client.query<{ id: string; project_id: string; starts_at: Date; ends_at: Date; location_text: string; label: string; buffer_after_minutes: number }>(
        "select id,project_id,starts_at,ends_at,location_text,label,buffer_after_minutes from public.event_segments where id=$1 for update",
        [id],
      );
      const row = segment.rows[0];
      if (!row) throw new Error("NOT_FOUND");

      const active = await client.query(
        `select id from public.booking_requests
          where project_id=$1 and status = any($2::public.booking_status[])
          limit 1 for update`,
        [row.project_id, ["slot_held", "deposit_pending", "deposit_verified_pending_approval", "confirmed", "in_progress"]],
      );
      if (active.rows.length) throw new Error("ACTIVE_BOOKING");

      await client.query(
        `update public.event_segments
            set starts_at=$1,ends_at=$2,location_text=$3,label=$4,buffer_after_minutes=$5,duration_pending=false
          where id=$5`,
        [new Date(parsed.data.startsAt), new Date(parsed.data.endsAt), parsed.data.location, parsed.data.label, parsed.data.bufferAfterMinutes, id],
      );
      await client.query(
        `insert into public.audit_log (actor_id,action,entity_type,entity_id,before_data,after_data)
         values ($1,'project.event_segment_confirmed','event_segment',$2,$3::jsonb,$4::jsonb)`,
        [context.user.id, id, JSON.stringify(row), JSON.stringify(parsed.data)],
      );
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") return NextResponse.json({ error: "Event segment not found." }, { status: 404 });
    if (error instanceof Error && error.message === "ACTIVE_BOOKING") return NextResponse.json({ error: "This project has an active hold or confirmed booking. Process a reschedule request before changing the schedule." }, { status: 409 });
    return NextResponse.json({ error: "Could not update event segment." }, { status: 409 });
  }
}
