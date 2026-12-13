import { NextResponse } from "next/server";
import { z } from "zod";

import { getNeonAdminContext } from "@/lib/auth/neon-context";
import { query, withTransaction } from "@/lib/db/pool";

const schema = z.object({
  serviceId: z.string().uuid().nullable().optional(),
  name: z.string().trim().min(2).max(120),
  description: z.string().max(1000).default(""),
  priceNgn: z.number().finite().min(0).max(100_000_000),
  isActive: z.boolean().default(true),
}).strict();

export async function POST(request: Request) {
  const context = await getNeonAdminContext();
  if (!context) return NextResponse.json({ error: "Director/manager access required." }, { status: 403 });

  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid add-on." }, { status: 400 }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Check add-on name and price." }, { status: 400 });

  try {
    const created = await withTransaction(async (client) => {
      const result = await client.query<{ id: string }>(
        `insert into public.service_addons (service_id,name,description,price_ngn,is_active)
         values ($1,$2,$3,$4,$5) returning id`,
        [parsed.data.serviceId ?? null, parsed.data.name, parsed.data.description, parsed.data.priceNgn, parsed.data.isActive],
      );
      const addon = result.rows[0];
      if (!addon) throw new Error("Add-on insert returned no row.");
      await client.query(
        `insert into public.audit_log (actor_id,action,entity_type,entity_id,after_data)
         values ($1,'service.addon_created','service_addon',$2,$3::jsonb)`,
        [context.user.id, addon.id, JSON.stringify(parsed.data)],
      );
      return addon;
    });
    return NextResponse.json({ ok: true, id: created.id }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Could not create add-on." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const context = await getNeonAdminContext();
  if (!context) return NextResponse.json({ error: "Director/manager access required." }, { status: 403 });

  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid add-on." }, { status: 400 }); }
  const parsed = schema.extend({ id: z.string().uuid() }).safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid add-on update." }, { status: 400 });

  try {
    await withTransaction(async (client) => {
      const before = await client.query(
        "select service_id,name,description,price_ngn,is_active from public.service_addons where id=$1 for update",
        [parsed.data.id],
      );
      if (!before.rows[0]) throw new Error("NOT_FOUND");
      await client.query(
        `update public.service_addons
            set service_id=$1,name=$2,description=$3,price_ngn=$4,is_active=$5
          where id=$6`,
        [parsed.data.serviceId ?? null, parsed.data.name, parsed.data.description, parsed.data.priceNgn, parsed.data.isActive, parsed.data.id],
      );
      await client.query(
        `insert into public.audit_log (actor_id,action,entity_type,entity_id,before_data,after_data)
         values ($1,'service.addon_updated','service_addon',$2,$3::jsonb,$4::jsonb)`,
        [context.user.id, parsed.data.id, JSON.stringify(before.rows[0]), JSON.stringify(parsed.data)],
      );
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") return NextResponse.json({ error: "Add-on not found." }, { status: 404 });
    return NextResponse.json({ error: "Could not update add-on." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const context = await getNeonAdminContext();
  if (!context) return NextResponse.json({ error: "Director/manager access required." }, { status: 403 });
  const id = new URL(request.url).searchParams.get("id");
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Invalid add-on." }, { status: 400 });

  try {
    const deleted = await withTransaction(async (client) => {
      const result = await client.query<{ id: string }>("delete from public.service_addons where id=$1 returning id", [id]);
      if (!result.rows[0]) return false;
      await client.query(
        `insert into public.audit_log (actor_id,action,entity_type,entity_id)
         values ($1,'service.addon_deleted','service_addon',$2)`,
        [context.user.id, id],
      );
      return true;
    });
    return deleted
      ? NextResponse.json({ ok: true })
      : NextResponse.json({ error: "Add-on not found." }, { status: 404 });
  } catch {
    return NextResponse.json({ error: "Could not delete add-on; it may already be attached to a project." }, { status: 409 });
  }
}
