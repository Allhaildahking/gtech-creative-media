import { NextResponse } from "next/server";
import { z } from "zod";

import { getNeonFinanceContext } from "@/lib/auth/neon-context";
import { withTransaction } from "@/lib/db/pool";

const schema = z.object({
  invoiceId: z.string().uuid(),
  amountNgn: z.number().finite().positive().max(100_000_000),
  provider: z.enum(["bank_transfer", "cash"]),
  providerReference: z.string().trim().max(120).nullable().optional(),
}).strict();

export async function POST(request: Request) {
  const context = await getNeonFinanceContext();
  if (!context) return NextResponse.json({ error: "Management access required." }, { status: 403 });

  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Enter a valid invoice, amount and payment method." }, { status: 400 });

  try {
    const paymentId = await withTransaction(async (client) => {
      const result = await client.query<{ id: string }>(
        "select public.record_manual_payment($1,$2,$3,$4,$5) as id",
        [
          context.user.id,
          parsed.data.invoiceId,
          parsed.data.amountNgn,
          parsed.data.provider,
          parsed.data.providerReference || null,
        ],
      );
      const id = result.rows[0]?.id;
      if (!id) throw new Error("Payment operation returned no identifier.");
      await client.query(
        `insert into public.audit_log (actor_id,action,entity_type,entity_id,after_data)
         values ($1,'finance.manual_payment_recorded','payment_transaction',$2,$3::jsonb)`,
        [context.user.id, id, JSON.stringify(parsed.data)],
      );
      return id;
    });
    return NextResponse.json({ ok: true, paymentId, status: "succeeded" }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Manual payment could not be recorded. Check the invoice balance and payment amount." }, { status: 409 });
  }
}
