import { NextResponse } from "next/server";
import { z } from "zod";

import { getNeonFinanceContext } from "@/lib/auth/neon-context";
import { withTransaction } from "@/lib/db/pool";

const schema = z.object({ status: z.enum(["succeeded", "failed"]) }).strict();

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const context = await getNeonFinanceContext();
  if (!context) return NextResponse.json({ error: "Management access required." }, { status: 403 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Invalid payment." }, { status: 400 });

  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid verification status." }, { status: 400 });

  try {
    const result = await withTransaction(async (client) => {
      const verified = await client.query<{ ok: boolean }>(
        "select public.verify_pending_payment($1,$2,$3) as ok",
        [context.user.id, id, parsed.data.status === "succeeded"],
      );
      if (!verified.rows[0]) throw new Error("PAYMENT_NOT_FOUND");
      await client.query(
        `insert into public.audit_log (actor_id,action,entity_type,entity_id,after_data)
         values ($1,'finance.payment_verification','payment_transaction',$2,$3::jsonb)`,
        [context.user.id, id, JSON.stringify({ status: parsed.data.status })],
      );
      return verified.rows[0].ok;
    });
    return NextResponse.json({ ok: result });
  } catch {
    return NextResponse.json({ error: "Payment could not be verified. It may no longer be pending." }, { status: 409 });
  }
}
