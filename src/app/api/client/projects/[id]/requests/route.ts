import { NextResponse } from "next/server";
import { z } from "zod";

import { getNeonAppContext } from "@/lib/auth/neon-context";
import { query, withTransaction } from "@/lib/db/pool";

const schema = z.object({
  type: z.enum(["cancellation", "reschedule"]),
  reason: z.string().trim().min(5).max(2000),
  startsAt: z.string().datetime({ offset: true }).optional(),
  endsAt: z.string().datetime({ offset: true }).optional(),
}).strict();

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const context = await getNeonAppContext();
  if (!context) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Project not found." }, { status: 404 });

  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Provide a reason and valid dates for a reschedule." }, { status: 400 });
  if (parsed.data.type === "reschedule" &&
      (!parsed.data.startsAt || !parsed.data.endsAt || new Date(parsed.data.endsAt) <= new Date(parsed.data.startsAt))) {
    return NextResponse.json({ error: "A valid new start and end time are required." }, { status: 400 });
  }

  const project = await query("select id from public.projects where id=$1 and client_id=$2", [id, context.user.id]);
  if (!project.rows[0]) return NextResponse.json({ error: "Project not found." }, { status: 404 });

  try {
    await withTransaction(async (client) => {
      await client.query(
        `insert into public.client_change_requests
          (project_id,client_id,request_type,reason,requested_starts_at,requested_ends_at)
         values ($1,$2,$3,$4,$5,$6)`,
        [id, context.user.id, parsed.data.type, parsed.data.reason, parsed.data.startsAt ? new Date(parsed.data.startsAt) : null, parsed.data.endsAt ? new Date(parsed.data.endsAt) : null],
      );
    });
    return NextResponse.json({ ok: true, message: "Your request has been sent to GTECH for review." }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Could not submit your request." }, { status: 500 });
  }
}
