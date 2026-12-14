import { NextResponse } from "next/server";
import { z } from "zod";

import { getNeonAppContext } from "@/lib/auth/neon-context";
import { query } from "@/lib/db/pool";

const schema = z.object({
  phone: z.string().trim().min(7).max(32).regex(/^[+0-9()\s.-]+$/),
}).strict();

export async function GET() {
  const context = await getNeonAppContext();
  if (!context) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  return NextResponse.json({
    role: context.profile.role,
    fullName: context.profile.full_name,
    phone: context.profile.phone,
    email: context.user.email,
  }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function PATCH(request: Request) {
  const context = await getNeonAppContext();
  if (!context) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid profile update." }, { status: 400 }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Enter a valid phone number." }, { status: 400 });
  await query("update public.profiles set phone=$1,updated_at=now() where id=$2", [parsed.data.phone, context.user.id]);
  return NextResponse.json({ ok: true });
}
