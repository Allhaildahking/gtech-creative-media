import { NextResponse } from "next/server";
import { z } from "zod";

import { getNeonAppContext } from "@/lib/auth/neon-context";
import { query } from "@/lib/db/pool";

const requestSchema = z.object({
  projectId: z.string().uuid(),
  invoiceId: z.string().uuid(),
}).strict();

export async function POST(request: Request) {
  const context = await getNeonAppContext();
  if (!context) return NextResponse.json({ error: "Sign in before requesting a booking hold." }, { status: 401 });

  let payload: unknown;
  try { payload = await request.json(); } catch { return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 }); }
  const parsed = requestSchema.safeParse(payload);
  if (!parsed.success) return NextResponse.json({ error: "A valid projectId and invoiceId are required." }, { status: 400 });

  const { projectId, invoiceId } = parsed.data;
  const invoice = await query<{ id: string; deposit_required_ngn: string; status: string }>(
    `select i.id,i.deposit_required_ngn,i.status
       from public.invoices i
       join public.projects p on p.id=i.project_id
      where i.id=$1 and i.project_id=$2 and p.client_id=$3
      limit 1`,
    [invoiceId, projectId, context.user.id],
  );
  const row = invoice.rows[0];
  if (!row || !["issued", "part_paid"].includes(row.status)) {
    return NextResponse.json({ error: "A current invoice for your project is required before reserving a slot." }, { status: 409 });
  }

  try {
    const result = await query<{ booking_request_id: string; hold_expires_at: Date }>(
      "select * from public.create_booking_hold_auto($1,$2,$3,$4)",
      [context.user.id, projectId, invoiceId, Number(row.deposit_required_ngn)],
    );
    const hold = result.rows[0];
    if (!hold?.booking_request_id || !hold?.hold_expires_at) {
      return NextResponse.json({ error: "The booking hold could not be created." }, { status: 500 });
    }
    return NextResponse.json({
      bookingRequestId: hold.booking_request_id,
      expiresAt: hold.hold_expires_at,
      holdMinutes: 15,
      message: "Your requested resources are held for 15 minutes. Payment and management approval are still required.",
    }, { status: 201 });
  } catch (error) {
    const code = (error as { code?: string })?.code;
    if (code === "23P01") return NextResponse.json({ error: "The requested resources are no longer available. Refresh availability and try again." }, { status: 409 });
    return NextResponse.json({ error: "The booking hold could not be created." }, { status: 409 });
  }
}
