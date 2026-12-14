import { NextResponse } from "next/server";

import { getNeonAppContext } from "@/lib/auth/neon-context";
import { query } from "@/lib/db/pool";
import { assertSafeObjectKey, createPrivateDownloadUrl } from "@/lib/storage/r2";

type DeliveryRow = {
  id: string;
  project_id: string;
  title: string;
  storage_bucket: string;
  storage_prefix: string;
};

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const context = await getNeonAppContext();
  if (!context) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ error: "Delivery not found." }, { status: 404 });
  }

  const result = await query<DeliveryRow>(
    `select d.id, d.project_id, d.title, d.storage_bucket, d.storage_prefix
       from public.project_deliveries d
       join public.projects p on p.id = d.project_id
      where d.id = $1
        and p.client_id = $2
        and d.download_enabled = true
        and (d.expires_at is null or d.expires_at > now())
      limit 1`,
    [id, context.user.id],
  );
  const delivery = result.rows[0];
  if (!delivery) return NextResponse.json({ error: "Delivery not found or unavailable." }, { status: 404 });

  const configuredBucket = process.env.R2_BUCKET_NAME;
  if (!configuredBucket || delivery.storage_bucket !== configuredBucket) {
    return NextResponse.json({ error: "Delivery storage is unavailable." }, { status: 503 });
  }

  const invoices = await query<{ paid_count: string; outstanding_count: string }>(
    `select
       count(*) filter (where status = 'paid')::text as paid_count,
       count(*) filter (where status not in ('paid','void'))::text as outstanding_count
       from public.invoices
      where project_id = $1`,
    [delivery.project_id],
  );
  const invoiceStatus = invoices.rows[0];
  if (!invoiceStatus || Number(invoiceStatus.paid_count) < 1 || Number(invoiceStatus.outstanding_count) > 0) {
    return NextResponse.json({ error: "Settle the outstanding balance before downloading final media." }, { status: 403 });
  }

  try {
    assertSafeObjectKey(delivery.storage_prefix);
    if (!delivery.storage_prefix.startsWith(`projects/${delivery.project_id}/deliveries/`)) {
      return NextResponse.json({ error: "Delivery not found." }, { status: 404 });
    }

    const signed = await createPrivateDownloadUrl({
      key: delivery.storage_prefix,
      fileName: delivery.title,
    });

    await query(
      `insert into public.audit_log (actor_id, action, entity_type, entity_id, after_data)
       values ($1, 'project.delivery_download_link_issued', 'project_delivery', $2, $3::jsonb)`,
      [context.user.id, delivery.id, JSON.stringify({ expires_in_seconds: signed.expiresIn })],
    );

    return NextResponse.redirect(signed.url, { status: 302 });
  } catch {
    return NextResponse.json({ error: "Could not generate a secure download link." }, { status: 503 });
  }
}
