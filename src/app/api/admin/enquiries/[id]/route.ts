import { NextResponse } from "next/server";
import { z } from "zod";

import { getNeonManagementContext } from "@/lib/auth/neon-context";
import { withTransaction } from "@/lib/db/pool";

const schema = z.object({
  status: z.enum(["new", "contacted", "quoted", "converted", "closed", "spam"]),
  internalNotes: z.string().max(5000),
}).strict();

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const context = await getNeonManagementContext();
  if (!context) return NextResponse.json({ error: "Management access required." }, { status: 403 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Invalid enquiry." }, { status: 400 });

  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid enquiry update." }, { status: 400 });

  try {
    await withTransaction(async (client) => {
      const before = await client.query(
        "select status,internal_notes from public.enquiries where id=$1 for update",
        [id],
      );
      if (!before.rows[0]) throw new Error("NOT_FOUND");
      await client.query(
        "update public.enquiries set status=$1,internal_notes=$2 where id=$3",
        [parsed.data.status, parsed.data.internalNotes, id],
      );
      await client.query(
        `insert into public.audit_log (actor_id,action,entity_type,entity_id,before_data,after_data)
         values ($1,'enquiry.updated','enquiry',$2,$3::jsonb,$4::jsonb)`,
        [context.user.id, id, JSON.stringify(before.rows[0]), JSON.stringify(parsed.data)],
      );
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") return NextResponse.json({ error: "Enquiry not found." }, { status: 404 });
    return NextResponse.json({ error: "Could not save enquiry." }, { status: 500 });
  }
}
