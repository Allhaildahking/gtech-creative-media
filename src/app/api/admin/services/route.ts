import { NextResponse } from "next/server";
import { z } from "zod";

import { getNeonAdminContext } from "@/lib/auth/neon-context";
import { withTransaction } from "@/lib/db/pool";

const schema = z.object({
  packageId: z.string().uuid(),
  price: z.number().finite().min(0).max(100_000_000),
  isStartingPrice: z.boolean(),
  inclusions: z.array(z.string().trim().min(1).max(120)).max(30).optional(),
  isActive: z.boolean().optional(),
}).strict();

export async function PATCH(request: Request) {
  const context = await getNeonAdminContext();
  if (!context) return NextResponse.json({ error: "Management access required." }, { status: 403 });

  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request body." }, { status: 400 }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid package or price." }, { status: 400 });

  try {
    await withTransaction(async (client) => {
      const current = await client.query<{ id: string; service_id: string; price_ngn: string }>(
        "select id,service_id,price_ngn from public.service_packages where id=$1 for update",
        [parsed.data.packageId],
      );
      const row = current.rows[0];
      if (!row) throw new Error("NOT_FOUND");
      const oldPrice = Number(row.price_ngn);

      await client.query(
        `update public.service_packages
            set price_ngn=$1,is_starting_price=$2,
                inclusions=coalesce($3::text[],inclusions),
                is_active=coalesce($4,is_active)
          where id=$5`,
        [parsed.data.price, parsed.data.isStartingPrice, parsed.data.inclusions ?? null, parsed.data.isActive ?? null, row.id],
      );

      const active = await client.query<{ price_ngn: string }>(
        "select price_ngn from public.service_packages where service_id=$1 and is_active=true",
        [row.service_id],
      );
      if (active.rows.length) {
        const startingPrice = Math.min(...active.rows.map((item) => Number(item.price_ngn)));
        await client.query("update public.services set starting_price_ngn=$1 where id=$2", [startingPrice, row.service_id]);
      }

      await client.query(
        `insert into public.service_price_history
          (service_id,package_id,old_price_ngn,new_price_ngn,changed_by,reason)
         values ($1,$2,$3,$4,$5,'Management price update')`,
        [row.service_id, row.id, oldPrice, parsed.data.price, context.user.id],
      );
      await client.query(
        `insert into public.audit_log (actor_id,action,entity_type,entity_id,before_data,after_data)
         values ($1,'service_package.price_updated','service_package',$2,$3::jsonb,$4::jsonb)`,
        [context.user.id, row.id, JSON.stringify({ price_ngn: oldPrice }), JSON.stringify({ price_ngn: parsed.data.price, is_starting_price: parsed.data.isStartingPrice })],
      );
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") return NextResponse.json({ error: "Package not found." }, { status: 404 });
    return NextResponse.json({ error: "Could not update package price." }, { status: 500 });
  }
}
