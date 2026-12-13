import { NextResponse } from "next/server";
import { z } from "zod";

import { getNeonAdminContext } from "@/lib/auth/neon-context";
import { query, withTransaction } from "@/lib/db/pool";

const schema = z.object({ downloadEnabled: z.boolean() }).strict();

type DeliveryRow = { id: string; project_id: string; download_enabled: boolean };

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const context = await getNeonAdminContext();
  if (!context) return NextResponse.json({ error: "Director/manager access required." }, { status: 403 });

  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Delivery not found." }, { status: 404 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid delivery setting." }, { status: 400 });

  const deliveryResult = await query<DeliveryRow>(
    "select id, project_id, download_enabled from public.project_deliveries where id = $1 limit 1",
    [id],
  );
  const delivery = deliveryResult.rows[0];
  if (!delivery) return NextResponse.json({ error: "Delivery not found." }, { status: 404 });

  if (parsed.data.downloadEnabled) {
    const invoiceResult = await query<{ paid_count: string; outstanding_count: string }>(
      `select
         count(*) filter (where status = 'paid')::text as paid_count,
         count(*) filter (where status not in ('paid','void'))::text as outstanding_count
         from public.invoices
        where project_id = $1`,
      [delivery.project_id],
    );
    const invoices = invoiceResult.rows[0];
    if (!invoices || Number(invoices.paid_count) < 1 || Number(invoices.outstanding_count) > 0) {
      return NextResponse.json({ error: "Final downloads stay locked until every invoice is paid." }, { status: 409 });
    }
  }

  try {
    await withTransaction(async (client) => {
      await client.query(
        "update public.project_deliveries set download_enabled = $1 where id = $2",
        [parsed.data.downloadEnabled, id],
      );
      await client.query(
        `insert into public.audit_log (actor_id, action, entity_type, entity_id, before_data, after_data)
         values ($1, 'project.delivery_access_changed', 'project_delivery', $2, $3::jsonb, $4::jsonb)`,
        [
          context.user.id,
          id,
          JSON.stringify({ download_enabled: delivery.download_enabled }),
          JSON.stringify({ download_enabled: parsed.data.downloadEnabled }),
        ],
      );
    });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Could not update delivery access." }, { status: 500 });
  }
}
