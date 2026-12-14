import { NextResponse } from "next/server";
import { z } from "zod";

import { getNeonAppContext } from "@/lib/auth/neon-context";
import { query, withTransaction } from "@/lib/db/pool";

const schema = z.object({
  subject: z.string().trim().min(3).max(150),
  description: z.string().trim().min(10).max(4000),
}).strict();

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const context = await getNeonAppContext();
  if (!context) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Project not found." }, { status: 404 });

  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Add a subject and describe the issue." }, { status: 400 });

  const project = await query("select id from public.projects where id=$1 and client_id=$2", [id, context.user.id]);
  if (!project.rows[0]) return NextResponse.json({ error: "Project not found." }, { status: 404 });

  try {
    await withTransaction(async (client) => {
      await client.query(
        "insert into public.project_complaints (project_id,client_id,subject,description) values ($1,$2,$3,$4)",
        [id, context.user.id, parsed.data.subject, parsed.data.description],
      );
    });
    return NextResponse.json({ ok: true, message: "Your complaint has been received." }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Could not submit your complaint." }, { status: 500 });
  }
}
