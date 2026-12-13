import { NextResponse } from "next/server";
import { z } from "zod";

import { getNeonAdminContext } from "@/lib/auth/neon-context";
import { withTransaction } from "@/lib/db/pool";

const schema = z.object({
  status: z.enum(["approved", "rejected", "hidden"]),
  publicResponse: z.string().max(2000).default(""),
}).strict();

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const context = await getNeonAdminContext();
  if (!context) return NextResponse.json({ error: "Director/manager access required." }, { status: 403 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Invalid review." }, { status: 400 });

  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid review decision." }, { status: 400 });

  try {
    await withTransaction(async (client) => {
      const before = await client.query<{ status: string }>("select status from public.client_reviews where id=$1 for update", [id]);
      if (!before.rows[0]) throw new Error("NOT_FOUND");
      await client.query(
        `update public.client_reviews
            set status=$1,public_response=$2,moderated_by=$3,moderated_at=now()
          where id=$4`,
        [parsed.data.status, parsed.data.publicResponse, context.user.id, id],
      );
      await client.query(
        `insert into public.audit_log (actor_id,action,entity_type,entity_id,before_data,after_data)
         values ($1,'review.moderated','client_review',$2,$3::jsonb,$4::jsonb)`,
        [context.user.id, id, JSON.stringify(before.rows[0]), JSON.stringify(parsed.data)],
      );
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") return NextResponse.json({ error: "Review not found." }, { status: 404 });
    return NextResponse.json({ error: "Could not update review." }, { status: 500 });
  }
}
