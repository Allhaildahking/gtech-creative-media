import { NextResponse } from "next/server";
import { Resend } from "resend";

import { query, withTransaction } from "@/lib/db/pool";

export const dynamic = "force-dynamic";

function escapeHtml(value: unknown) {
  const entities: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return String(value ?? "").replace(/[&<>"']/g, (char) => entities[char] ?? char);
}

function emailContent(template: string, payload: Record<string, unknown>) {
  const title = String(payload.title ?? "An update from GTECH Creative Media");
  const message = String(payload.message ?? "There's an update to your GTECH project.");
  const subject = template === "booking_confirmed" ? "Your GTECH booking is confirmed"
    : template === "payment_received" ? "GTECH payment update"
    : template === "enquiry_received" ? "GTECH has received your enquiry" : title;
  const html = "<div style='font-family:Arial,sans-serif;max-width:600px;margin:auto;background:#101114;color:#f4f1e9;padding:32px;border-radius:16px'><p style='color:#c9a45c;letter-spacing:3px;font-size:12px'>GTECH CREATIVE MEDIA</p><h1 style='font-size:26px'>" + escapeHtml(title) + "</h1><p style='line-height:1.7;color:#c5c2bb'>" + escapeHtml(message) + "</p><p style='color:#c9a45c;margin-top:30px'>Stories, made timeless.</p></div>";
  return { subject, html, text: title + "\n\n" + message + "\n\nGTECH Creative Media" };
}

export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== "Bearer " + secret) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  let expired = 0;
  try {
    const expiry = await query<{ count: number }>("select public.expire_booking_holds($1) as count", [250]);
    expired = Number(expiry.rows[0]?.count ?? 0);
  } catch {
    return NextResponse.json({ error: "Could not expire booking holds." }, { status: 500 });
  }

  const waitlist = await query<{
    id: string; project_id: string; client_id: string; client_email: string | null;
    project_ref: string; check_count: number;
  }>(
    `select w.id,w.project_id,w.check_count,p.client_id,p.client_email,p.project_ref
       from public.booking_waitlist w
       join public.projects p on p.id=w.project_id
      where w.status='pending'
      order by w.created_at asc
      limit 100`,
  );
  let waitlistNotified = 0;

  for (const entry of waitlist.rows) {
    if (!entry.client_id || !entry.client_email) {
      await query("update public.booking_waitlist set last_checked_at=now(),check_count=$1 where id=$2 and status='pending'", [Number(entry.check_count ?? 0) + 1, entry.id]);
      continue;
    }

    const availability = await query<{ result: { available?: boolean } }>(
      "select public.preview_booking_availability($1,$2) as result",
      [entry.client_id, entry.project_id],
    );
    if (!availability.rows[0]?.result?.available) {
      await query("update public.booking_waitlist set last_checked_at=now(),check_count=$1 where id=$2 and status='pending'", [Number(entry.check_count ?? 0) + 1, entry.id]);
      continue;
    }

    const marked = await query<{ id: string }>(
      `update public.booking_waitlist
          set status='notified',notified_at=now(),last_checked_at=now(),check_count=$1
        where id=$2 and status='pending'
        returning id`,
      [Number(entry.check_count ?? 0) + 1, entry.id],
    );
    if (!marked.rows[0]) continue;

    const message = `Resources have opened for your preferred dates on project ${entry.project_ref}. This is a notification only; no slot is reserved. Contact GTECH to confirm the quote and request a new 15-minute hold.`;
    try {
      await withTransaction(async (client) => {
        const notices = [
          { email: entry.client_email!, userId: entry.client_id, key: "waitlist_availability", payload: { title: "Availability update from GTECH", message } },
          ...(process.env.GTECH_ADMIN_EMAIL ? [{ email: process.env.GTECH_ADMIN_EMAIL, userId: null, key: "waitlist_admin", payload: { title: "A waitlist request can be reviewed", message: `Project ${entry.project_ref} now appears to have resource availability. Please review and contact the client.` } }] : []),
        ];
        for (const notice of notices) {
          await client.query(
            "insert into public.notification_outbox (recipient_email,recipient_user_id,template_key,payload) values ($1,$2,$3,$4::jsonb)",
            [notice.email, notice.userId, notice.key, JSON.stringify(notice.payload)],
          );
        }
      });
      waitlistNotified++;
    } catch {
      await query("update public.booking_waitlist set status='pending',notified_at=null where id=$1", [entry.id]);
    }
  }

  // Check provider configuration before claiming outbox rows. Otherwise a missing
  // Resend key would strand claimed notifications in a processing state.
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  if (!apiKey || !from) {
    return NextResponse.json({
      expiredHolds: expired,
      waitlistNotified,
      claimed: 0,
      sent: 0,
      failed: 0,
      emailProviderConfigured: false,
      warning: "Email provider is not configured; queued notifications were left untouched.",
    });
  }

  const jobs = await query<{
    id: string; channel: string; recipient_email: string | null; template_key: string;
    payload: Record<string, unknown> | null; attempts: number;
  }>("select * from public.claim_notification_outbox($1)", [50]);

  const resend = new Resend(apiKey);
  let sent = 0;
  let failed = 0;
  for (const job of jobs.rows) {
    if (job.channel !== "email" || !job.recipient_email) {
      await query("select public.finish_notification_outbox($1,$2,$3,$4)", [job.id, "failed", "Unsupported channel or missing recipient.", new Date(Date.now() + 60 * 60 * 1000)]);
      failed++;
      continue;
    }
    try {
      const content = emailContent(job.template_key, job.payload ?? {});
      const { error } = await resend.emails.send({ from, to: job.recipient_email, subject: content.subject, html: content.html, text: content.text });
      if (error) throw new Error(error.message);
      await query("select public.finish_notification_outbox($1,$2,$3,$4)", [job.id, "sent", null, null]);
      sent++;
    } catch (error) {
      const attempts = Number(job.attempts ?? 1);
      const terminal = attempts >= 6;
      const delay = Math.min(12 * 60, Math.pow(2, attempts) * 5);
      await query(
        "select public.finish_notification_outbox($1,$2,$3,$4)",
        [job.id, terminal ? "cancelled" : "failed", error instanceof Error ? error.message : "Email delivery failed.", new Date(Date.now() + delay * 60 * 1000)],
      );
      failed++;
    }
  }

  return NextResponse.json({ expiredHolds: expired, waitlistNotified, claimed: jobs.rows.length, sent, failed });
}
