import { NextResponse } from "next/server";
import { z } from "zod";

import { getNeonAppContext } from "@/lib/auth/neon-context";
import { withTransaction } from "@/lib/db/pool";

const schema = z.object({
  startsAt: z.string().datetime({ offset: true }),
  endsAt: z.string().datetime({ offset: true }),
  reason: z.string().trim().min(3).max(1000),
}).strict();

export async function POST(request: Request) {
  const context = await getNeonAppContext();
  if (!context) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (context.profile.role !== "staff") return NextResponse.json({ error: "Staff access required." }, { status: 403 });

  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success || new Date(parsed.data.endsAt) <= new Date(parsed.data.startsAt)) {
    return NextResponse.json({ error: "Choose a valid leave period." }, { status: 400 });
  }

  try {
    await withTransaction(async (client) => {
      await client.query(
        "insert into public.staff_leave_requests (staff_user_id,starts_at,ends_at,reason) values ($1,$2,$3,$4)",
        [context.user.id, new Date(parsed.data.startsAt), new Date(parsed.data.endsAt), parsed.data.reason],
      );
    });
    return NextResponse.json({ ok: true, message: "Leave request sent to management." }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Could not submit leave request." }, { status: 500 });
  }
}
