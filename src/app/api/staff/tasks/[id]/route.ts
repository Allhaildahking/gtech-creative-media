import { NextResponse } from "next/server";
import { z } from "zod";

import { getNeonAppContext } from "@/lib/auth/neon-context";
import { withTransaction } from "@/lib/db/pool";

const schema = z.object({ status: z.enum(["pending", "in_progress", "under_review", "completed", "on_hold"]) }).strict();

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const context = await getNeonAppContext();
  if (!context) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (context.profile.role !== "staff") return NextResponse.json({ error: "Staff access required." }, { status: 403 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Invalid task." }, { status: 400 });

  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid task status." }, { status: 400 });

  try {
    await withTransaction(async (client) => {
      const task = await client.query<{ status: string }>(
        "select status from public.project_tasks where id=$1 and assigned_to=$2 for update",
        [id, context.user.id],
      );
      if (!task.rows[0]) throw new Error("NOT_ASSIGNED");
      await client.query("update public.project_tasks set status=$1 where id=$2 and assigned_to=$3", [parsed.data.status, id, context.user.id]);
      await client.query(
        `insert into public.audit_log (actor_id,action,entity_type,entity_id,before_data,after_data)
         values ($1,'staff.task_status_updated','project_task',$2,$3::jsonb,$4::jsonb)`,
        [context.user.id, id, JSON.stringify({ status: task.rows[0].status }), JSON.stringify(parsed.data)],
      );
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_ASSIGNED") return NextResponse.json({ error: "Task not found or not assigned to you." }, { status: 404 });
    return NextResponse.json({ error: "Could not update task." }, { status: 500 });
  }
}
