import { NextResponse } from "next/server";
import { z } from "zod";

import { getNeonAppContext } from "@/lib/auth/neon-context";
import { withTransaction } from "@/lib/db/pool";

const schema = z.object({
  rating: z.number().int().min(1).max(5),
  reviewText: z.string().trim().max(2000).default(""),
}).strict();

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const context = await getNeonAppContext();
  if (!context) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Project not found." }, { status: 404 });

  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Choose a rating from 1 to 5." }, { status: 400 });

  try {
    await withTransaction(async (client) => {
      const project = await client.query<{ status: string }>(
        "select status from public.projects where id=$1 and client_id=$2",
        [id, context.user.id],
      );
      if (project.rows[0]?.status !== "completed") throw new Error("NOT_COMPLETED");
      await client.query(
        "insert into public.client_reviews (project_id,client_id,rating,review_text) values ($1,$2,$3,$4)",
        [id, context.user.id, parsed.data.rating, parsed.data.reviewText],
      );
    });
    return NextResponse.json({ ok: true, message: "Thank you. Your review has been sent for moderation." }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_COMPLETED") return NextResponse.json({ error: "Reviews are available after project completion." }, { status: 409 });
    const code = (error as { code?: string })?.code;
    if (code === "23505") return NextResponse.json({ error: "A review may already exist for this project." }, { status: 409 });
    return NextResponse.json({ error: "Could not submit your review." }, { status: 409 });
  }
}
