import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const requestSchema = z.object({
  projectId: z.string().uuid(),
  invoiceId: z.string().uuid(),
}).strict();

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return NextResponse.json({ error: "Sign in before requesting a booking hold." }, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  const parsed = requestSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json({ error: "A valid projectId and invoiceId are required." }, { status: 400 });
  }

  const { projectId, invoiceId } = parsed.data;
  const { data: project, error: projectError } = await supabase
    .from("projects")
    .select("id")
    .eq("id", projectId)
    .eq("client_id", user.id)
    .maybeSingle();

  if (projectError || !project) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }

  const { data: invoice, error: invoiceError } = await supabase
    .from("invoices")
    .select("id, project_id, deposit_required_ngn, status")
    .eq("id", invoiceId)
    .eq("project_id", projectId)
    .maybeSingle();

  if (invoiceError || !invoice || !["issued", "part_paid"].includes(invoice.status)) {
    return NextResponse.json({ error: "A current invoice is required before reserving a slot." }, { status: 409 });
  }

  try {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("create_booking_hold_auto", {
      p_client_id: user.id,
      p_project_id: projectId,
      p_invoice_id: invoiceId,
      p_deposit_required_ngn: invoice.deposit_required_ngn,
    });

    if (error) {
      const conflict = error.code === "23P01";
      return NextResponse.json(
        { error: conflict ? "The requested resources are no longer available. Refresh availability and try again." : error.message },
        { status: conflict ? 409 : 400 },
      );
    }

    const hold = Array.isArray(data) ? data[0] : data;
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
    const message = error instanceof Error ? error.message : "Booking service is not configured.";
    return NextResponse.json({ error: message }, { status: 503 });
  }
}
