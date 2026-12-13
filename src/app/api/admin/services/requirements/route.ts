import { NextResponse } from "next/server";
import { z } from "zod";

import { getNeonAdminContext } from "@/lib/auth/neon-context";
import { withTransaction } from "@/lib/db/pool";

const schema = z.object({
  serviceId: z.string().uuid(),
  resourceKind: z.enum(["staff", "equipment", "vehicle", "other"]),
  skill: z.string().trim().min(2).max(80),
  quantity: z.number().int().min(1).max(20),
  required: z.boolean().default(true),
}).strict();

export async function POST(request: Request) {
  const context = await getNeonAdminContext();
  if (!context) return NextResponse.json({ error: "Director/manager access required." }, { status: 403 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Enter a service, resource type, skill and quantity." }, { status: 400 });

  try {
    const id = await withTransaction(async (client) => {
      const service = await client.query("select id from public.services where id=$1", [parsed.data.serviceId]);
      if (!service.rows[0]) throw new Error("SERVICE_NOT_FOUND");
      const result = await client.query<{ id: string }>(
        `insert into public.service_resource_requirements
          (service_id,resource_kind,skill,quantity,is_required)
         values ($1,$2,$3,$4,$5)
         on conflict (service_id,resource_kind,skill)
         do update set quantity=excluded.quantity,is_required=excluded.is_required
         returning id`,
        [parsed.data.serviceId, parsed.data.resourceKind, parsed.data.skill, parsed.data.quantity, parsed.data.required],
      );
      const row = result.rows[0];
      if (!row) throw new Error("REQUIREMENT_SAVE_FAILED");
      await client.query(
        `insert into public.audit_log (actor_id,action,entity_type,entity_id,after_data)
         values ($1,'service.resource_requirement_saved','service_resource_requirement',$2,$3::jsonb)`,
        [context.user.id, row.id, JSON.stringify(parsed.data)],
      );
      return row.id;
    });
    return NextResponse.json({ ok: true, id });
  } catch (error) {
    if (error instanceof Error && error.message === "SERVICE_NOT_FOUND") return NextResponse.json({ error: "Service not found." }, { status: 404 });
    return NextResponse.json({ error: "Could not save resource requirement." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const context = await getNeonAdminContext();
  if (!context) return NextResponse.json({ error: "Director/manager access required." }, { status: 403 });
  const id = new URL(request.url).searchParams.get("id");
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Invalid requirement." }, { status: 400 });

  try {
    const deleted = await withTransaction(async (client) => {
      const result = await client.query("delete from public.service_resource_requirements where id=$1 returning id", [id]);
      if (!result.rows[0]) return false;
      await client.query(
        `insert into public.audit_log (actor_id,action,entity_type,entity_id)
         values ($1,'service.resource_requirement_removed','service_resource_requirement',$2)`,
        [context.user.id, id],
      );
      return true;
    });
    return deleted ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Requirement not found." }, { status: 404 });
  } catch {
    return NextResponse.json({ error: "Could not remove requirement." }, { status: 500 });
  }
}
