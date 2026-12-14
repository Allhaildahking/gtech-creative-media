import { NextResponse } from "next/server";
import { z } from "zod";

import { getNeonFinanceContext } from "@/lib/auth/neon-context";
import { withTransaction } from "@/lib/db/pool";

const schema = z.object({
  category: z.enum(["travel", "equipment_rental", "supplies", "production", "software", "marketing", "transport", "other"]),
  description: z.string().trim().min(3).max(300),
  vendor: z.string().trim().max(150).nullable().optional(),
  amountNgn: z.number().finite().positive().max(100_000_000),
  projectId: z.string().uuid().nullable().optional(),
  incurredAt: z.string().datetime({ offset: true }).optional(),
}).strict();

export async function POST(request: Request) {
  const context = await getNeonFinanceContext();
  if (!context) return NextResponse.json({ error: "Finance access required." }, { status: 403 });

  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid expense." }, { status: 400 }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Check the expense details and amount." }, { status: 400 });

  try {
    const expense = await withTransaction(async (client) => {
      const result = await client.query<{ id: string }>(
        `insert into public.business_expenses
          (category,description,vendor,amount_ngn,project_id,incurred_at,recorded_by)
         values ($1,$2,$3,$4,$5,$6,$7) returning id`,
        [
          parsed.data.category,
          parsed.data.description,
          parsed.data.vendor ?? null,
          parsed.data.amountNgn,
          parsed.data.projectId ?? null,
          parsed.data.incurredAt ?? new Date(),
          context.user.id,
        ],
      );
      const row = result.rows[0];
      if (!row) throw new Error("Expense insert returned no row.");
      await client.query(
        `insert into public.audit_log (actor_id,action,entity_type,entity_id,after_data)
         values ($1,'finance.expense_recorded','business_expense',$2,$3::jsonb)`,
        [context.user.id, row.id, JSON.stringify(parsed.data)],
      );
      return row;
    });
    return NextResponse.json({ ok: true, id: expense.id }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Could not record expense." }, { status: 500 });
  }
}
