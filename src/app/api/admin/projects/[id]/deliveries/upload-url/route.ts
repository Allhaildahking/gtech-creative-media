import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";

import { getNeonAdminContext } from "@/lib/auth/neon-context";
import { query } from "@/lib/db/pool";
import { createPrivateUploadUrl } from "@/lib/storage/r2";

const MAX_UPLOAD_BYTES = 500 * 1024 * 1024;
const schema = z.object({
  fileName: z.string().trim().min(1).max(180),
  contentType: z.enum([
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/heic",
    "video/mp4",
    "video/quicktime",
    "application/pdf",
  ]),
  size: z.number().int().positive().max(MAX_UPLOAD_BYTES),
}).strict();

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const context = await getNeonAdminContext();
  if (!context) return NextResponse.json({ error: "Director/manager access required." }, { status: 403 });

  const { id: projectId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(projectId)) {
    return NextResponse.json({ error: "Invalid project." }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid upload request." }, { status: 400 });
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Unsupported file or file exceeds the 500 MB limit." }, { status: 400 });
  }

  const project = await query<{ id: string }>(
    "select id from public.projects where id = $1 limit 1",
    [projectId],
  );
  if (!project.rows[0]) return NextResponse.json({ error: "Project not found." }, { status: 404 });

  const extension = parsed.data.fileName.split(".").pop()?.replace(/[^a-zA-Z0-9]/g, "").slice(0, 8) || "bin";
  const objectKey = `projects/${projectId}/deliveries/${randomUUID()}.${extension}`;

  try {
    const signed = await createPrivateUploadUrl({
      key: objectKey,
      contentType: parsed.data.contentType,
      contentLength: parsed.data.size,
    });

    return NextResponse.json({
      objectKey,
      uploadUrl: signed.url,
      method: "PUT",
      headers: { "Content-Type": parsed.data.contentType },
      expiresIn: signed.expiresIn,
    });
  } catch {
    return NextResponse.json({ error: "Private media storage is not configured or the upload could not be authorized." }, { status: 503 });
  }
}
