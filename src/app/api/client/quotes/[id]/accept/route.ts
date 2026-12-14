import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";

import { getNeonAppContext } from "@/lib/auth/neon-context";
import { withTransaction } from "@/lib/db/pool";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const context = await getNeonAppContext();
  if (!context) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Quote not found." }, { status: 404 });

  try {
    const accepted = await withTransaction(async (client) => {
      const quoteResult = await client.query<{
        id: string; project_id: string; quote_number: string; status: string; currency: string;
        subtotal_ngn: string; discount_ngn: string; tax_ngn: string; total_ngn: string;
        deposit_percent: string; expires_at: Date | null; terms_snapshot: string; lines_snapshot: unknown;
      }>(
        "select id,project_id,quote_number,status,currency,subtotal_ngn,discount_ngn,tax_ngn,total_ngn,deposit_percent,expires_at,terms_snapshot,lines_snapshot from public.project_quotes where id=$1 for update",
        [id],
      );
      const quote = quoteResult.rows[0];
      if (!quote || quote.status !== "sent") throw new Error("QUOTE_UNAVAILABLE");
      if (quote.expires_at && new Date(quote.expires_at) <= new Date()) throw new Error("QUOTE_EXPIRED");

      const projectResult = await client.query<{ id: string; project_ref: string; client_email: string | null }>(
        "select id,project_ref,client_email from public.projects where id=$1 and client_id=$2 for update",
        [quote.project_id, context.user.id],
      );
      const project = projectResult.rows[0];
      if (!project) throw new Error("NOT_OWNER");

      const invoiceId = randomUUID();
      const invoiceNumber = "INV-" + randomUUID().slice(0, 8).toUpperCase();
      const total = Number(quote.total_ngn);
      const deposit = Math.round(total * Number(quote.deposit_percent) / 100);
      await client.query(
        `insert into public.invoices
          (id,project_id,quote_id,invoice_number,status,currency,subtotal_ngn,discount_ngn,tax_ngn,total_ngn,
           deposit_required_ngn,lines_snapshot,business_details_snapshot,issued_at)
         values ($1,$2,$3,$4,'issued',$5,$6,$7,$8,$9,$10,$11::jsonb,$12::jsonb,now())`,
        [
          invoiceId, project.id, quote.id, invoiceNumber, quote.currency, Number(quote.subtotal_ngn),
          Number(quote.discount_ngn), Number(quote.tax_ngn), total, deposit,
          JSON.stringify(quote.lines_snapshot), JSON.stringify({ business_name: "GTECH Creative Media", currency: "NGN" }),
        ],
      );

      const holdResult = await client.query<{ booking_request_id: string; hold_expires_at: Date }>(
        "select * from public.create_booking_hold_auto($1,$2,$3,$4)",
        [context.user.id, project.id, invoiceId, deposit],
      );
      const hold = holdResult.rows[0];
      if (!hold?.booking_request_id || !hold?.hold_expires_at) throw new Error("HOLD_NOT_CREATED");

      await client.query("update public.project_quotes set status='accepted',accepted_at=now() where id=$1", [quote.id]);
      await client.query("update public.projects set status='quoted' where id=$1", [project.id]);

      const notifications: Array<{
        recipient_email: string;
        recipient_user_id: string | null;
        template_key: string;
        payload: { title: string; message: string };
      }> = [{
        recipient_email: project.client_email ?? context.user.email,
        recipient_user_id: context.user.id,
        template_key: "quote_accepted",
        payload: {
          title: "Your GTECH quote is accepted",
          message: `Invoice ${invoiceNumber} is ready. Your requested resources are held for 15 minutes; submit the 60% deposit proof before the hold expires.`,
        },
      }];
      if (process.env.GTECH_ADMIN_EMAIL) {
        notifications.push({
          recipient_email: process.env.GTECH_ADMIN_EMAIL,
          recipient_user_id: null,
          template_key: "quote_accepted_admin",
          payload: {
            title: "Client accepted a quote",
            message: `Project ${project.project_ref} accepted quote ${quote.quote_number}. Verify the deposit and approve the booking.`,
          },
        });
      }
      for (const notification of notifications) {
        await client.query(
          "insert into public.notification_outbox (recipient_email,recipient_user_id,template_key,payload) values ($1,$2,$3,$4::jsonb)",
          [notification.recipient_email, notification.recipient_user_id, notification.template_key, JSON.stringify(notification.payload)],
        );
      }

      await client.query(
        `insert into public.audit_log (actor_id,action,entity_type,entity_id,after_data)
         values ($1,'project.quote_accepted','project_quote',$2,$3::jsonb)`,
        [context.user.id, quote.id, JSON.stringify({ invoice_id: invoiceId, booking_request_id: hold.booking_request_id, deposit_required_ngn: deposit })],
      );
      return { invoiceId, invoiceNumber, bookingRequestId: hold.booking_request_id, expiresAt: hold.hold_expires_at, deposit };
    });

    return NextResponse.json({
      ok: true,
      invoiceId: accepted.invoiceId,
      invoiceNumber: accepted.invoiceNumber,
      bookingRequestId: accepted.bookingRequestId,
      expiresAt: accepted.expiresAt,
      depositRequiredNgn: accepted.deposit,
      message: "Quote accepted. Your requested resources are held for 15 minutes. The booking is not confirmed until the deposit is verified and GTECH approves it.",
    });
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_OWNER") return NextResponse.json({ error: "Quote not found." }, { status: 404 });
    if (error instanceof Error && error.message === "QUOTE_EXPIRED") return NextResponse.json({ error: "This quote has expired. Ask GTECH for an updated quote." }, { status: 409 });
    if (error instanceof Error && error.message === "QUOTE_UNAVAILABLE") return NextResponse.json({ error: "This quote is no longer available for acceptance." }, { status: 409 });
    return NextResponse.json({ error: "Your quote is valid, but the requested time/resources need another availability check. No payment is due until a hold is confirmed." }, { status: 409 });
  }
}
