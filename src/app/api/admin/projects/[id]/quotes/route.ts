import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";

import { getNeonAdminContext } from "@/lib/auth/neon-context";
import { withTransaction } from "@/lib/db/pool";

const lineSchema = z.object({
  description: z.string().trim().min(2).max(200),
  quantity: z.number().int().min(1).max(100),
  unitPriceNgn: z.number().finite().min(0).max(100_000_000),
}).strict();

const schema = z.object({
  lines: z.array(lineSchema).min(1).max(40),
  discountNgn: z.number().finite().min(0).default(0),
  taxNgn: z.literal(0).default(0),
  depositPercent: z.literal(60).default(60),
  terms: z.string().max(5000).default("A 60% deposit is required to confirm the booking. Final media is released after the full balance is paid."),
  expiresAt: z.string().datetime({ offset: true }).nullable().optional(),
}).strict();

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const context = await getNeonAdminContext();
  if (!context) return NextResponse.json({ error: "Director/manager access required." }, { status: 403 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Invalid project." }, { status: 400 });

  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid quote details." }, { status: 400 }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Add at least one valid quote line and check the totals." }, { status: 400 });

  const subtotal = parsed.data.lines.reduce((sum, line) => sum + line.quantity * line.unitPriceNgn, 0);
  if (parsed.data.discountNgn > subtotal) return NextResponse.json({ error: "Discount cannot exceed the subtotal." }, { status: 400 });
  const total = subtotal - parsed.data.discountNgn + parsed.data.taxNgn;
  if (total <= 0) return NextResponse.json({ error: "Quote total must be greater than zero." }, { status: 400 });
  if (parsed.data.expiresAt && new Date(parsed.data.expiresAt) <= new Date()) return NextResponse.json({ error: "Quote expiry must be in the future." }, { status: 400 });

  const quoteNumber = "Q-" + randomUUID().slice(0, 8).toUpperCase();
  const expiresAt = parsed.data.expiresAt ? new Date(parsed.data.expiresAt) : new Date(Date.now() + 7 * 86_400_000);

  try {
    const quote = await withTransaction(async (client) => {
      const project = await client.query<{ id: string; project_ref: string; client_email: string | null }>(
        "select id,project_ref,client_email from public.projects where id=$1 for update",
        [id],
      );
      if (!project.rows[0]) throw new Error("PROJECT_NOT_FOUND");

      const inserted = await client.query<{ id: string }>(
        `insert into public.project_quotes
          (project_id,quote_number,status,currency,subtotal_ngn,discount_ngn,tax_ngn,total_ngn,
           deposit_percent,expires_at,terms_snapshot,lines_snapshot,created_by)
         values ($1,$2,'sent','NGN',$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11)
         returning id`,
        [
          id, quoteNumber, subtotal, parsed.data.discountNgn, parsed.data.taxNgn, total,
          parsed.data.depositPercent, expiresAt, parsed.data.terms,
          JSON.stringify(parsed.data.lines), context.user.id,
        ],
      );
      const row = inserted.rows[0];
      if (!row) throw new Error("QUOTE_INSERT_FAILED");

      await client.query("update public.projects set status='quoted' where id=$1", [id]);
      if (project.rows[0].client_email) {
        await client.query(
          `insert into public.notification_outbox (recipient_email,template_key,payload)
           values ($1,'quote_sent',$2::jsonb)`,
          [
            project.rows[0].client_email,
            JSON.stringify({
              title: "GTECH has prepared your quote",
              message: `Quote ${quoteNumber} for project ${project.rows[0].project_ref} is ready in your client space. Review and accept it to continue.`,
            }),
          ],
        );
      }
      await client.query(
        `insert into public.audit_log (actor_id,action,entity_type,entity_id,after_data)
         values ($1,'project.quote_sent','project_quote',$2,$3::jsonb)`,
        [context.user.id, row.id, JSON.stringify({ quote_number: quoteNumber, total_ngn: total, deposit_percent: parsed.data.depositPercent })],
      );
      return row;
    });
    return NextResponse.json({ ok: true, quoteId: quote.id, quoteNumber, totalNgn: total }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "PROJECT_NOT_FOUND") return NextResponse.json({ error: "Project not found." }, { status: 404 });
    return NextResponse.json({ error: "Could not create quote." }, { status: 500 });
  }
}
