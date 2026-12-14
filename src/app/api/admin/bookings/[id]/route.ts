import { NextResponse } from "next/server";
import { z } from "zod";

import { getNeonAdminContext } from "@/lib/auth/neon-context";
import { withTransaction } from "@/lib/db/pool";

const schema = z.object({
  action: z.enum(["approve", "reject"]),
  reason: z.string().max(1000).optional(),
}).strict();

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const context = await getNeonAdminContext();
  if (!context) return NextResponse.json({ error: "Director/manager access required." }, { status: 403 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Invalid booking." }, { status: 400 });

  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid booking action." }, { status: 400 });

  try {
    const ok = await withTransaction(async (client) => {
      const result = parsed.data.action === "approve"
        ? await client.query<{ ok: boolean }>("select public.confirm_booking_after_deposit($1,$2) as ok", [id, context.user.id])
        : await client.query<{ ok: boolean }>("select public.reject_booking_request($1,$2,$3) as ok", [id, context.user.id, parsed.data.reason || "Not approved"]);
      if (!result.rows[0]?.ok) throw new Error("BOOKING_ACTION_REJECTED");

      const booking = await client.query<{ project_id: string }>(
        "select project_id from public.booking_requests where id=$1",
        [id],
      );
      const projectId = booking.rows[0]?.project_id;
      if (projectId) {
        await client.query(
          "update public.booking_waitlist set status=$1 where booking_request_id=$2 and status = any($3::text[])",
          [parsed.data.action === "approve" ? "converted" : "cancelled", id, ["pending", "notified"]],
        );
        const project = await client.query<{ client_email: string | null; project_ref: string }>(
          "select client_email,project_ref from public.projects where id=$1",
          [projectId],
        );
        const row = project.rows[0];
        if (row?.client_email) {
          await client.query(
            `insert into public.notification_outbox (recipient_email,template_key,payload)
             values ($1,$2,$3::jsonb)`,
            [
              row.client_email,
              parsed.data.action === "approve" ? "booking_confirmed" : "booking_rejected",
              JSON.stringify({
                title: parsed.data.action === "approve" ? "Your GTECH booking is confirmed" : "Update on your GTECH booking",
                message: parsed.data.action === "approve"
                  ? `Your booking ${row.project_ref} has been approved by GTECH.`
                  : `Your booking request ${row.project_ref} was not approved. The GTECH team will contact you about next steps.`,
              }),
            ],
          );
        }
      }
      return true;
    });
    return NextResponse.json({ ok });
  } catch {
    return NextResponse.json({ error: "Booking action could not be completed. Check payment and resource availability." }, { status: 409 });
  }
}
