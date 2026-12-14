import { NextResponse } from "next/server";
import { z } from "zod";

import { getNeonAdminContext } from "@/lib/auth/neon-context";
import { query, withTransaction } from "@/lib/db/pool";
import { assertSafeObjectKey, privateObjectExists } from "@/lib/storage/r2";

const allowedPreviewTypes = ["image/jpeg","image/png","image/webp","image/heic","video/mp4","video/quicktime"] as const;
const schema = z.object({
  title: z.string().trim().min(2).max(150),
  objectKey: z.string().min(20).max(700),
  previewObjectKey: z.string().min(20).max(700),
  contentType: z.enum(["image/jpeg","image/png","image/webp","image/heic","video/mp4","video/quicktime","application/pdf"]),
  previewContentType: z.enum(allowedPreviewTypes),
  fileSizeBytes: z.number().int().positive().max(500 * 1024 * 1024),
  expiryDays: z.number().int().min(1).max(365).default(30),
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
    return NextResponse.json({ error: "Invalid delivery details." }, { status: 400 });
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid delivery file, preview or title." }, { status: 400 });

  const { objectKey, previewObjectKey } = parsed.data;
  try {
    assertSafeObjectKey(objectKey);
    assertSafeObjectKey(previewObjectKey);
  } catch {
    return NextResponse.json({ error: "Invalid media object key." }, { status: 400 });
  }
  if (
    !objectKey.startsWith(`projects/${projectId}/deliveries/`) ||
    !previewObjectKey.startsWith(`projects/${projectId}/previews/`)
  ) {
    return NextResponse.json({ error: "The media objects do not belong to this project." }, { status: 403 });
  }

  const project = await query<{ id: string }>(
    "select id from public.projects where id = $1 limit 1",
    [projectId],
  );
  if (!project.rows[0]) return NextResponse.json({ error: "Project not found." }, { status: 404 });

  try {
    const [originalExists, previewExists] = await Promise.all([
      privateObjectExists(objectKey),
      privateObjectExists(previewObjectKey),
    ]);
    if (!originalExists || !previewExists) {
      return NextResponse.json({ error: "Upload both the final file and its gallery preview before registering delivery." }, { status: 409 });
    }
  } catch {
    return NextResponse.json({ error: "Could not verify the private uploads." }, { status: 503 });
  }

  const bucket = process.env.R2_BUCKET_NAME;
  if (!bucket) return NextResponse.json({ error: "Private media storage is not configured." }, { status: 503 });
  const expiresAt = new Date(Date.now() + parsed.data.expiryDays * 86_400_000);

  try {
    const delivery = await withTransaction(async (client) => {
      const inserted = await client.query<{ id: string }>(
        `insert into public.project_deliveries
          (project_id, title, storage_bucket, storage_prefix, preview_object_key,
           content_type, preview_content_type, file_size_bytes, available_at,
           expires_at, download_enabled, created_by)
         values ($1,$2,$3,$4,$5,$6,$7,$8,now(),$9,false,$10)
         returning id`,
        [
          projectId,
          parsed.data.title,
          bucket,
          objectKey,
          previewObjectKey,
          parsed.data.contentType,
          parsed.data.previewContentType,
          parsed.data.fileSizeBytes,
          expiresAt,
          context.user.id,
        ],
      );
      const row = inserted.rows[0];
      if (!row) throw new Error("Delivery insert returned no row.");

      await client.query(
        `insert into public.audit_log (actor_id, action, entity_type, entity_id, after_data)
         values ($1, 'project.delivery_uploaded', 'project_delivery', $2, $3::jsonb)`,
        [context.user.id, row.id, JSON.stringify({
          title: parsed.data.title,
          storage_bucket: bucket,
          storage_prefix: objectKey,
          preview_object_key: previewObjectKey,
          expires_at: expiresAt.toISOString(),
        })],
      );
      return row;
    });

    return NextResponse.json({ ok: true, deliveryId: delivery.id }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Could not register the delivery." }, { status: 500 });
  }
}
