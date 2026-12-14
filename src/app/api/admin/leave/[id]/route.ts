import { NextResponse } from "next/server";
import { z } from "zod";

import { getNeonAdminContext } from "@/lib/auth/neon-context";
import { withTransaction } from "@/lib/db/pool";

const schema = z.object({ status: z.enum(["approved", "rejected"]) }).strict();

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const context = await getNeonAdminContext();
  if (!context) return NextResponse.json({ error: "Director/manager access required." }, { status: 403 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Invalid leave request." }, { status: 400 });

  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid leave decision." }, { status: 400 });

  try {
    await withTransaction(async (client) => {
      const leave = await client.query<{ status: string }>(
        "select status from public.staff_leave_requests where id=$1 for update",
        [id],
      );
      if (!leave.rows[0] || leave.rows[0].status !== "pending") throw new Error("NOT_PENDING");
      await client.query(
        "update public.staff_leave_requests set status=$1,reviewed_by=$2,reviewed_at=now() where id=$3",
        [parsed.data.status, context.user.id, id],
      );
      await client.query(
        `insert into public.audit_log (actor_id,action,entity_type,entity_id,after_data)
         values ($1,'staff.leave_reviewed','staff_leave_request',$2,$3::jsonb)`,
        [context.user.id, id, JSON.stringify(parsed.data)],
      );
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    const code = (error as { code?: string })?.code;
    if (error instanceof Error && error.message === "NOT_PENDING") return NextResponse.json({ error: "Leave request not found or already reviewed." }, { status: 409 });
    if (code === "23P01") return NextResponse.json({ error: "This leave request overlaps an existing booking or resource hold. Reschedule the booking or adjust the leave dates." }, { status: 409 });
    if (code === "22023") return NextResponse.json({ error: "This staff member does not yet have a scheduling resource. Configure the staff resource before approving leave." }, { status: 409 });
    return NextResponse.json({ error: "Could not update leave request." }, { status: 500 });
  }
}
