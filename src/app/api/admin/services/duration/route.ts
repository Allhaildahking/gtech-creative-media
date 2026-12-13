import { NextResponse } from "next/server";
import { z } from "zod";

import { getNeonAdminContext } from "@/lib/auth/neon-context";
import { withTransaction } from "@/lib/db/pool";

const schema = z.object({ serviceId: z.string().uuid(), durationMinutes: z.number().int().min(15).max(1440) }).strict();

export async function PATCH(request: Request) {
  const context = await getNeonAdminContext();
  if (!context) return NextResponse.json({ error: "Director/manager access required." }, { status: 403 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Duration must be between 15 minutes and 24 hours." }, { status: 400 });

  try {
    await withTransaction(async (client) => {
      const before = await client.query<{ default_duration_minutes: number; duration_is_configured: boolean }>(
        "select default_duration_minutes,duration_is_configured from public.services where id=$1 for update",
        [parsed.data.serviceId],
      );
      if (!before.rows[0]) throw new Error("NOT_FOUND");
      await client.query(
        "update public.services set default_duration_minutes=$1,duration_is_configured=true where id=$2",
        [parsed.data.durationMinutes, parsed.data.serviceId],
      );
      await client.query(
        `insert into public.audit_log (actor_id,action,entity_type,entity_id,before_data,after_data)
         values ($1,'service.duration_configured','service',$2,$3::jsonb,$4::jsonb)`,
        [context.user.id, parsed.data.serviceId, JSON.stringify(before.rows[0]), JSON.stringify({ default_duration_minutes: parsed.data.durationMinutes, duration_is_configured: true })],
      );
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") return NextResponse.json({ error: "Service not found." }, { status: 404 });
    return NextResponse.json({ error: "Could not save service duration." }, { status: 500 });
  }
}
