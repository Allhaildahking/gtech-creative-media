import { NextResponse } from "next/server";

import { getNeonAppContext } from "@/lib/auth/neon-context";
import { query } from "@/lib/db/pool";
import { assertSafeObjectKey, createPrivateDownloadUrl } from "@/lib/storage/r2";

type ProjectRow = { id: string };
type DeliveryRow = {
  id: string;
  title: string;
  storage_bucket: string;
  preview_object_key: string;
  preview_content_type: string;
  expires_at: Date | null;
  download_enabled: boolean;
};

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const context = await getNeonAppContext();
  if (!context) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const { id: projectId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(projectId)) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }

  const project = await query<ProjectRow>(
    "select id from public.projects where id = $1 and client_id = $2 limit 1",
    [projectId, context.user.id],
  );
  if (!project.rows[0]) return NextResponse.json({ error: "Project not found." }, { status: 404 });

  const bucket = process.env.R2_BUCKET_NAME;
  if (!bucket) return NextResponse.json({ error: "Private gallery storage is unavailable." }, { status: 503 });

  const result = await query<DeliveryRow>(
    `select id, title, storage_bucket, preview_object_key, preview_content_type, expires_at, download_enabled
       from public.project_deliveries
      where project_id = $1
        and preview_object_key is not null
        and available_at is not null
        and (expires_at is null or expires_at > now())
      order by available_at desc, created_at desc`,
    [projectId],
  );

  try {
    const galleries = await Promise.all(result.rows.map(async (delivery) => {
      if (delivery.storage_bucket !== bucket) return null;
      assertSafeObjectKey(delivery.preview_object_key);
      if (!delivery.preview_object_key.startsWith(`projects/${projectId}/previews/`)) return null;

      const preview = await createPrivateDownloadUrl({
        key: delivery.preview_object_key,
        fileName: delivery.title,
        inline: true,
      });

      return {
        id: delivery.id,
        title: delivery.title,
        previewUrl: preview.url,
        previewContentType: delivery.preview_content_type,
        previewExpiresIn: preview.expiresIn,
        downloadEnabled: delivery.download_enabled,
        downloadUrl: delivery.download_enabled ? `/api/deliveries/${delivery.id}/download` : null,
      };
    }));

    return NextResponse.json(
      { projectId, galleries: galleries.filter((item) => item !== null) },
      { headers: { "Cache-Control": "private, no-store, max-age=0" } },
    );
  } catch {
    return NextResponse.json({ error: "Could not prepare the private gallery." }, { status: 503 });
  }
}
