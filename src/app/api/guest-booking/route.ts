import { createHash, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db/pool";

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
const headers = { "Cache-Control": "no-store, private", "Referrer-Policy": "no-referrer" };
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("accept_quote"), quoteId: z.string().uuid() }).strict(),
  z.object({ action: z.literal("submit_payment"), amountNgn: z.number().finite().positive().max(100_000_000), providerReference: z.string().trim().min(4).max(120) }).strict(),
]);
function getToken(request: Request) {
  const token = new URL(request.url).searchParams.get("token") ?? "";
  return /^[a-f0-9]{64}$/.test(token) ? token : null;
}

export async function GET(request: Request) {
  const token = getToken(request);
  if (!token) return NextResponse.json({ error: "A valid private booking link is required." }, { status: 400, headers });
  try { await query("select public.expire_booking_holds(500)"); } catch { /* migration may still be deploying */ }
  try {
    const result = await query(
      `select g.reference,g.full_name,g.status,g.created_at,
        p.id as project_id,p.project_ref,p.title,
        q.id as quote_id,q.quote_number,q.status as quote_status,q.total_ngn as quote_total_ngn,
        q.deposit_percent,q.expires_at as quote_expires_at,q.terms_snapshot,q.lines_snapshot,
        i.id as invoice_id,i.invoice_number,i.total_ngn as invoice_total_ngn,
        i.deposit_required_ngn,i.status as invoice_status,
        b.id as booking_request_id,b.status as booking_status,
        h.expires_at as hold_expires_at,h.released_at as hold_released_at,
        pt.status as latest_payment_status,pt.amount_ngn as latest_payment_amount,
        pt.provider_reference as latest_payment_reference,pt.created_at as latest_payment_at
       from public.guest_booking_requests g
       left join public.projects p on p.id=g.converted_project_id
       left join lateral (select * from public.project_quotes where project_id=p.id order by created_at desc limit 1) q on true
       left join lateral (select * from public.invoices where project_id=p.id order by created_at desc limit 1) i on true
       left join lateral (select * from public.booking_requests where project_id=p.id order by created_at desc limit 1) b on true
       left join public.booking_holds h on h.booking_request_id=b.id and h.released_at is null
       left join lateral (select * from public.payment_transactions where invoice_id=i.id order by created_at desc limit 1) pt on true
       where g.access_token_hash=$1 and g.access_token_expires_at>now()
       limit 1`,
      [hashToken(token)],
    );
    const row = result.rows[0];
    if (!row) return NextResponse.json({ error: "This booking link is invalid or has expired." }, { status: 404, headers });
    return NextResponse.json(row, { headers });
  } catch {
    return NextResponse.json({ error: "Booking details are temporarily unavailable." }, { status: 503, headers });
  }
}

export async function POST(request: Request) {
  const token = getToken(request);
  if (!token) return NextResponse.json({ error: "A valid private booking link is required." }, { status: 400, headers });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400, headers }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Check the quote or payment details." }, { status: 400, headers });

  try {
    const result = await withTransaction(async (client) => {
      const guestResult = await client.query<{ id: string; converted_project_id: string | null }>(
        "select id,converted_project_id from public.guest_booking_requests where access_token_hash=$1 and access_token_expires_at>now() for update",
        [hashToken(token)],
      );
      const guest = guestResult.rows[0];
      if (!guest) throw new Error("LINK_INVALID");
      if (!guest.converted_project_id) throw new Error("NOT_REVIEWED");

      if (parsed.data.action === "accept_quote") {
        const quoteResult = await client.query<{
          id: string; project_id: string; quote_number: string; status: string; currency: string;
          subtotal_ngn: string; discount_ngn: string; tax_ngn: string; total_ngn: string;
          deposit_percent: string; expires_at: Date | null; terms_snapshot: string; lines_snapshot: unknown;
        }>(
          "select id,project_id,quote_number,status,currency,subtotal_ngn,discount_ngn,tax_ngn,total_ngn,deposit_percent,expires_at,terms_snapshot,lines_snapshot from public.project_quotes where id=$1 and project_id=$2 for update",
          [parsed.data.quoteId, guest.converted_project_id],
        );
        const quote = quoteResult.rows[0];
        if (!quote || quote.status !== "sent") throw new Error("QUOTE_UNAVAILABLE");
        if (quote.expires_at && new Date(quote.expires_at) <= new Date()) throw new Error("QUOTE_EXPIRED");
        const invoiceId = randomUUID();
        const invoiceNumber = "INV-" + randomUUID().slice(0, 8).toUpperCase();
        const total = Number(quote.total_ngn);
        const deposit = Math.ceil(total * Number(quote.deposit_percent) / 100);
        await client.query(
          `insert into public.invoices
            (id,project_id,quote_id,invoice_number,status,currency,subtotal_ngn,discount_ngn,tax_ngn,total_ngn,
             deposit_required_ngn,lines_snapshot,business_details_snapshot,issued_at)
           values ($1,$2,$3,$4,'issued',$5,$6,$7,$8,$9,$10,$11::jsonb,$12::jsonb,now())`,
          [invoiceId, guest.converted_project_id, quote.id, invoiceNumber, quote.currency,
            Number(quote.subtotal_ngn), Number(quote.discount_ngn), Number(quote.tax_ngn), total,
            deposit, JSON.stringify(quote.lines_snapshot), JSON.stringify({ business_name: "GTECH Creative Media", currency: "NGN" })],
        );
        const hold = await client.query<{ booking_request_id: string; hold_expires_at: Date }>(
          "select * from public.create_booking_hold_auto(null,$1,$2,$3)",
          [guest.converted_project_id, invoiceId, deposit],
        );
        const holdRow = hold.rows[0];
        if (!holdRow?.booking_request_id) throw new Error("HOLD_FAILED");
        await client.query("update public.project_quotes set status='accepted',accepted_at=now() where id=$1", [quote.id]);
        await client.query("update public.projects set status='quoted' where id=$1", [guest.converted_project_id]);
        return { action: "quote_accepted", invoiceNumber, depositRequiredNgn: deposit, holdExpiresAt: holdRow.hold_expires_at };
      }

      const payment = parsed.data;
      const invoiceResult = await client.query<{
        id: string; project_id: string; total_ngn: string; deposit_required_ngn: string; paid_ngn: string; pending_payment_count: number;
        booking_request_id: string; booking_status: string; hold_expires_at: Date | null;
      }>(
        `select i.id,i.project_id,i.total_ngn,i.deposit_required_ngn,
           coalesce((select sum(pa.amount_ngn) from public.payment_allocations pa join public.payment_transactions paid on paid.id=pa.payment_id where pa.invoice_id=i.id and paid.status='succeeded'),0) as paid_ngn,
           (select count(*)::int from public.payment_transactions pending where pending.invoice_id=i.id and pending.status='pending') as pending_payment_count,
           b.id as booking_request_id,b.status as booking_status,h.expires_at as hold_expires_at
          from public.invoices i
          join public.booking_requests b on b.invoice_id=i.id
          join public.booking_holds h on h.booking_request_id=b.id and h.released_at is null
         where i.project_id=$1 order by i.created_at desc limit 1 for update of i,b,h`,
        [guest.converted_project_id],
      );
      const invoice = invoiceResult.rows[0];
      if (!invoice || invoice.booking_status !== "slot_held" || !invoice.hold_expires_at || new Date(invoice.hold_expires_at) <= new Date()) throw new Error("HOLD_EXPIRED");
      if (Number(invoice.pending_payment_count) > 0) throw new Error("PAYMENT_PENDING");
      if (payment.amountNgn < Math.max(0, Number(invoice.deposit_required_ngn) - Number(invoice.paid_ngn))) throw new Error("DEPOSIT_TOO_SMALL");
      if (payment.amountNgn > Number(invoice.total_ngn) - Number(invoice.paid_ngn)) throw new Error("PAYMENT_TOO_LARGE");
      const inserted = await client.query<{ id: string }>(
        `insert into public.payment_transactions
          (project_id,invoice_id,provider,provider_reference,amount_ngn,status,is_manual,provider_payload)
         values ($1,$2,'bank_transfer',$3,$4,'pending',true,$5::jsonb) returning id`,
        [invoice.project_id, invoice.id, payment.providerReference, payment.amountNgn, JSON.stringify({ submitted_by: "guest_booking_portal" })],
      );
      await client.query("update public.booking_holds set expires_at=now()+interval '24 hours' where booking_request_id=$1 and released_at is null", [invoice.booking_request_id]);
      await client.query("update public.booking_requests set deposit_due_at=now()+interval '24 hours' where id=$1", [invoice.booking_request_id]);
      await client.query(
        "insert into public.booking_events (booking_request_id,from_status,to_status,reason,metadata) values ($1,'slot_held','slot_held',$2,$3::jsonb)",
        [invoice.booking_request_id, "Guest submitted transfer amount and reference; hold extended for 24-hour manual verification.", JSON.stringify({ payment_id: inserted.rows[0]?.id })],
      );
      return { action: "payment_submitted", paymentId: inserted.rows[0]?.id, verificationWindowHours: 24 };
    });
    return NextResponse.json({ ok: true, ...result }, { headers });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "";
    const errors: Record<string, [string, number]> = {
      LINK_INVALID: ["This booking link is invalid or has expired.", 404],
      NOT_REVIEWED: ["GTECH has received your request. Your private link will show a quote after the team reviews it.", 409],
      QUOTE_UNAVAILABLE: ["This quote is no longer available.", 409],
      QUOTE_EXPIRED: ["This quote has expired. Contact GTECH for an updated quote.", 409],
      HOLD_EXPIRED: ["The 15-minute hold has expired. Contact GTECH to recheck availability before paying.", 409],
      DEPOSIT_TOO_SMALL: ["The amount must cover the remaining deposit shown on your invoice.", 400],
      PAYMENT_PENDING: ["A transfer is already awaiting verification. Please wait for GTECH to review it before submitting another.", 409],
      PAYMENT_TOO_LARGE: ["The amount cannot exceed the invoice total.", 400],
    };
    const [message, status] = errors[reason] ?? ["Could not complete that booking step. Contact GTECH if you have already transferred.", 409];
    return NextResponse.json({ error: message }, { status, headers });
  }
}
