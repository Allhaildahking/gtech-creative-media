import { NextResponse } from "next/server";
import { z } from "zod";

import { getNeonAdminContext } from "@/lib/auth/neon-context";
import { withTransaction } from "@/lib/db/pool";

const schema = z.object({
  resourceId: z.string().uuid(),
  dayOfWeek: z.number().int().min(0).max(6),
  startsAt: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  endsAt: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
}).strict();

export async function POST(request: Request) {
  const context = await getNeonAdminContext();
  if (!context) return NextResponse.json({ error: "Director/manager access required." }, { status: 403 });

  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success || parsed.data.startsAt >= parsed.data.endsAt) return NextResponse.json({ error: "Choose a valid weekday and time range." }, { status: 400 });

  try {
    await withTransaction(async (client) => {
      const resource = await client.query<{ id: string }>("select id from public.resources where id=$1", [parsed.data.resourceId]);
      if (!resource.rows[0]) throw new Error("RESOURCE_NOT_FOUND");
      await client.query(
        `insert into public.resource_weekly_availability
          (resource_id,day_of_week,starts_at,ends_at,timezone)
         values ($1,$2,$3::time,$4::time,'Africa/Lagos')
         on conflict (resource_id,day_of_week,starts_at,ends_at)
         do update set timezone=excluded.timezone`,
        [parsed.data.resourceId, parsed.data.dayOfWeek, parsed.data.startsAt, parsed.data.endsAt],
      );
      await client.query(
        `insert into public.audit_log (actor_id,action,entity_type,entity_id,after_data)
         values ($1,'resource.availability_saved','resource',$2,$3::jsonb)`,
        [context.user.id, parsed.data.resourceId, JSON.stringify(parsed.data)],
      );
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "RESOURCE_NOT_FOUND") return NextResponse.json({ error: "Resource not found." }, { status: 404 });
    return NextResponse.json({ error: "Could not save availability. Check whether this time already exists." }, { status: 409 });
  }
}
