import { NextResponse } from "next/server";
import { z } from "zod";

import { getNeonAdminContext } from "@/lib/auth/neon-context";
import { withTransaction } from "@/lib/db/pool";

const schema = z.object({
  resourceId: z.string().uuid(),
  label: z.string().trim().min(2).max(120),
  startsAt: z.string().datetime({ offset: true }),
  endsAt: z.string().datetime({ offset: true }),
  kind: z.enum(["manual_block", "maintenance"]),
}).strict();

export async function POST(request: Request) {
  const context = await getNeonAdminContext();
  if (!context) return NextResponse.json({ error: "Director/manager access required." }, { status: 403 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success || new Date(parsed.data.endsAt) <= new Date(parsed.data.startsAt)) {
    return NextResponse.json({ error: "Choose a valid resource and time range." }, { status: 400 });
  }

  try {
    const id = await withTransaction(async (client) => {
      const resource = await client.query("select id from public.resources where id=$1", [parsed.data.resourceId]);
      if (!resource.rows[0]) throw new Error("RESOURCE_NOT_FOUND");
      const inserted = await client.query<{ id: string }>(
        `insert into public.resource_allocations
          (resource_id,allocation_kind,label,starts_at,ends_at,event_segment_id,booking_request_id)
         values ($1,$2,$3,$4,$5,null,null) returning id`,
        [parsed.data.resourceId, parsed.data.kind, parsed.data.label, new Date(parsed.data.startsAt), new Date(parsed.data.endsAt)],
      );
      const row = inserted.rows[0];
      if (!row) throw new Error("BLOCK_INSERT_FAILED");
      await client.query(
        `insert into public.audit_log (actor_id,action,entity_type,entity_id,after_data)
         values ($1,'resource.block_created','resource_allocation',$2,$3::jsonb)`,
        [context.user.id, row.id, JSON.stringify(parsed.data)],
      );
      return row.id;
    });
    return NextResponse.json({ ok: true, id });
  } catch (error) {
    if (error instanceof Error && error.message === "RESOURCE_NOT_FOUND") return NextResponse.json({ error: "Resource not found." }, { status: 404 });
    const code = (error as { code?: string })?.code;
    if (code === "23P01") return NextResponse.json({ error: "This resource is already allocated during that time." }, { status: 409 });
    return NextResponse.json({ error: "Could not create resource block." }, { status: 409 });
  }
}
