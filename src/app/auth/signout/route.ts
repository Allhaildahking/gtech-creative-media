import { NextResponse } from "next/server";
import { neonAuth } from "@/lib/neon-auth/server";

export async function POST(request: Request) {
  await neonAuth.signOut();
  return NextResponse.redirect(new URL("/login", request.url), { status: 303 });
}
