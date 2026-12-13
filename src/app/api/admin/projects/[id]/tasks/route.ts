import { NextResponse } from "next/server";
import { z } from "zod";

import { getNeonAdminContext } from "@/lib/auth/neon-context";
import { withTransaction } from "@/lib/db/pool";

const schema = z.object({
  title: z.string().trim().min(2).max(150),
  description: z.string().max(2000).default(""),
  assignedTo: z.string().uuid().nullable().optional(),
  dueAt: z.string().datetime({ offset: true }).nullable().optional(),
}).strict();

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const context = await getNeonAdminContext();
  if (!context) return NextResponse.json({ error: "Director/manager access required." }, { status: 403 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Invalid project." }, { status: 400 });

  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Enter a task title and valid details." }, { status: 400 });

  try {
    const task = await withTransaction(async (client) => {
      const project = await client.query("select id from public.projects where id=$1", [id]);
      if (!project.rows[0]) throw new Error("PROJECT_NOT_FOUND");
      if (parsed.data.assignedTo) {
        const staff = await client.query(
          "select user_id from public.staff_profiles where user_id=$1 and is_active=true limit 1",
          [parsed.data.assignedTo],
        );
        if (!staff.rows[0]) throw new Error("INVALID_ASSIGNEE");
      }
      const inserted = await client.query<{ id: string }>(
        `insert into public.project_tasks (project_id,title,description,assigned_to,due_at,created_by)
         values ($1,$2,$3,$4,$5,$6) returning id`,
        [id, parsed.data.title, parsed.data.description, parsed.data.assignedTo ?? null, parsed.data.dueAt ? new Date(parsed.data.dueAt) : null, context.user.id],
      );
      const row = inserted.rows[0];
      if (!row) throw new Error("TASK_INSERT_FAILED");
      await client.query(
        `insert into public.audit_log (actor_id,action,entity_type,entity_id,after_data)
         values ($1,'project.task_created','project_task',$2,$3::jsonb)`,
        [context.user.id, row.id, JSON.stringify(parsed.data)],
      );
      return row;
    });
    return NextResponse.json({ ok: true, taskId: task.id }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "PROJECT_NOT_FOUND") return NextResponse.json({ error: "Project not found." }, { status: 404 });
    if (error instanceof Error && error.message === "INVALID_ASSIGNEE") return NextResponse.json({ error: "Assignee must be an active GTECH staff member." }, { status: 400 });
    return NextResponse.json({ error: "Could not create task." }, { status: 500 });
  }
}
