import { NextResponse } from "next/server";
import { z } from "zod";

import { getNeonAdminContext } from "@/lib/auth/neon-context";
import { query, withTransaction } from "@/lib/db/pool";
import { assertSafeObjectKey, privateObjectExists } from "@/lib/storage/r2";

const schema = z.object({
  title: z.string().trim().min(2).max(150),
  objectKey: z.string().min(20).max(700),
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
  if (!parsed.success) return NextResponse.json({ error: "Invalid delivery file or title." }, { status: 400 });

  const objectKey = parsed.data.objectKey;
  try {
    assertSafeObjectKey(objectKey);
  } catch {
    return NextResponse.json({ error: "Invalid media object key." }, { status: 400 });
  }
  if (!objectKey.startsWith(`projects/${projectId}/deliveries/`)) {
    return NextResponse.json({ error: "The media object does not belong to this project." }, { status: 403 });
  }

  const project = await query<{ id: string }>(
    "select id from public.projects where id = $1 limit 1",
    [projectId],
  );
  if (!project.rows[0]) return NextResponse.json({ error: "Project not found." }, { status: 404 });

  try {
    if (!(await privateObjectExists(objectKey))) {
      return NextResponse.json({ error: "Upload not found. Upload the file before registering delivery." }, { status: 409 });
    }
  } catch {
    return NextResponse.json({ error: "Could not verify the private upload." }, { status: 503 });
  }

  const bucket = process.env.R2_BUCKET_NAME;
  if (!bucket) return NextResponse.json({ error: "Private media storage is not configured." }, { status: 503 });
  const expiresAt = new Date(Date.now() + parsed.data.expiryDays * 86_400_000);

  try {
    const delivery = await withTransaction(async (client) => {
      const inserted = await client.query<{ id: string }>(
        `insert into public.project_deliveries
          (project_id, title, storage_bucket, storage_prefix, available_at, expires_at, download_enabled, created_by)
         values ($1, $2, $3, $4, now(), $5, false, $6)
         returning id`,
        [projectId, parsed.data.title, bucket, objectKey, expiresAt, context.user.id],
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
