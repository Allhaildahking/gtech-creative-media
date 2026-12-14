import { NextResponse } from "next/server";
import { z } from "zod";

import { getNeonAdminContext } from "@/lib/auth/neon-context";
import { withTransaction } from "@/lib/db/pool";

const schema = z.object({
  status: z.enum(["pending", "in_progress", "under_review", "completed", "on_hold"]),
  assignedTo: z.string().uuid().nullable().optional(),
}).strict();

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const context = await getNeonAdminContext();
  if (!context) return NextResponse.json({ error: "Director/manager access required." }, { status: 403 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Invalid task." }, { status: 400 });

  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid task update." }, { status: 400 });

  try {
    await withTransaction(async (client) => {
      const before = await client.query<{ status: string; assigned_to: string | null }>(
        "select status,assigned_to from public.project_tasks where id=$1 for update",
        [id],
      );
      if (!before.rows[0]) throw new Error("NOT_FOUND");
      if (parsed.data.assignedTo) {
        const staff = await client.query(
          "select user_id from public.staff_profiles where user_id=$1 and is_active=true limit 1",
          [parsed.data.assignedTo],
        );
        if (!staff.rows[0]) throw new Error("INVALID_ASSIGNEE");
      }
      await client.query(
        "update public.project_tasks set status=$1,assigned_to=$2 where id=$3",
        [parsed.data.status, parsed.data.assignedTo ?? before.rows[0].assigned_to, id],
      );
      await client.query(
        `insert into public.audit_log (actor_id,action,entity_type,entity_id,before_data,after_data)
         values ($1,'project.task_updated','project_task',$2,$3::jsonb,$4::jsonb)`,
        [context.user.id, id, JSON.stringify(before.rows[0]), JSON.stringify(parsed.data)],
      );
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") return NextResponse.json({ error: "Task not found." }, { status: 404 });
    if (error instanceof Error && error.message === "INVALID_ASSIGNEE") return NextResponse.json({ error: "Assignee must be active staff." }, { status: 400 });
    return NextResponse.json({ error: "Could not update task." }, { status: 500 });
  }
}
