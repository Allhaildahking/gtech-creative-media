import { NextResponse } from "next/server";
import { z } from "zod";

import { getNeonAdminContext } from "@/lib/auth/neon-context";
import { withTransaction } from "@/lib/db/pool";

const schema = z.object({
  approved: z.boolean(),
  reviewNote: z.string().max(2000).default(""),
}).strict();

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const context = await getNeonAdminContext();
  if (!context) return NextResponse.json({ error: "Director/manager access required." }, { status: 403 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Invalid request." }, { status: 400 });

  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid decision." }, { status: 400 });

  try {
    await withTransaction(async (client) => {
      const resolved = await client.query<{ ok: boolean }>(
        "select public.resolve_client_change_request($1,$2,$3,$4) as ok",
        [id, context.user.id, parsed.data.approved, parsed.data.reviewNote],
      );
      if (!resolved.rows[0]?.ok) throw new Error("REQUEST_NOT_RESOLVED");

      const change = await client.query<{ project_id: string; request_type: string }>(
        "select project_id,request_type from public.client_change_requests where id=$1",
        [id],
      );
      const row = change.rows[0];
      if (row) {
        const project = await client.query<{ client_email: string | null; project_ref: string }>(
          "select client_email,project_ref from public.projects where id=$1",
          [row.project_id],
        );
        if (project.rows[0]?.client_email) {
          await client.query(
            `insert into public.notification_outbox (recipient_email,template_key,payload)
             values ($1,'change_request_reviewed',$2::jsonb)`,
            [
              project.rows[0].client_email,
              JSON.stringify({
                title: `Update on your ${row.request_type} request`,
                message: `Your request for project ${project.rows[0].project_ref} was ${parsed.data.approved ? "approved" : "not approved"}. ${parsed.data.reviewNote}`,
              }),
            ],
          );
        }
      }
    });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "The change request could not be resolved." }, { status: 409 });
  }
}
