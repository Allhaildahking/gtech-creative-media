import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";

import { getNeonAdminContext } from "@/lib/auth/neon-context";
import { query, withTransaction } from "@/lib/db/pool";
import { uploadPrivateObject, deletePrivateObject } from "@/lib/storage/r2";

const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp", "video/mp4"]);
const maxSize = 50 * 1024 * 1024;

export async function POST(request: Request) {
  const context = await getNeonAdminContext();
  if (!context) return NextResponse.json({ error: "Director/manager access required." }, { status: 403 });

  let form: FormData;
  try { form = await request.formData(); } catch { return NextResponse.json({ error: "Invalid upload form." }, { status: 400 }); }
  const title = String(form.get("title") ?? "").trim();
  const category = String(form.get("category") ?? "").trim();
  const description = String(form.get("description") ?? "").trim();
  const altText = String(form.get("altText") ?? "").trim();
  const isPublished = form.get("isPublished") === "true";
  const sourceType = String(form.get("sourceType") ?? "owned");
  const consentId = String(form.get("consentId") ?? "").trim();
  const file = form.get("file");

  if (title.length < 2 || title.length > 120 || category.length < 2 || category.length > 60 ||
      altText.length < 5 || altText.length > 240 || !["owned", "client_consent"].includes(sourceType)) {
    return NextResponse.json({ error: "Add a title, category and descriptive alt text." }, { status: 400 });
  }
  if (!(file instanceof File) || !allowedTypes.has(file.type) || file.size <= 0 || file.size > maxSize) {
    return NextResponse.json({ error: "Choose a JPG, PNG, WebP or MP4 file up to 50 MB." }, { status: 400 });
  }

  if (sourceType === "client_consent") {
    if (!/^[0-9a-f-]{36}$/i.test(consentId)) return NextResponse.json({ error: "Choose a recorded portfolio consent for client media." }, { status: 400 });
    const consent = await query<{ id: string; purpose: string; granted: boolean; withdrawn_at: Date | null }>(
      "select id,purpose,granted,withdrawn_at from public.media_consents where id=$1",
      [consentId],
    );
    const row = consent.rows[0];
    if (!row || row.purpose !== "portfolio" || !row.granted || row.withdrawn_at) {
      return NextResponse.json({ error: "That portfolio consent is not active. Ask the client for permission before publishing." }, { status: 403 });
    }
  }

  const extension = file.type === "image/jpeg" ? "jpg" : file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "mp4";
  const objectKey = `portfolio/${randomUUID()}.${extension}`;
  try {
    await uploadPrivateObject({ key: objectKey, body: new Uint8Array(await file.arrayBuffer()), contentType: file.type });
  } catch {
    return NextResponse.json({ error: "Could not upload this portfolio file to private storage." }, { status: 503 });
  }

  try {
    const item = await withTransaction(async (client) => {
      const inserted = await client.query<{ id: string }>(
        `insert into public.portfolio_items
          (title,category,description,alt_text,storage_path,media_type,is_published,source_type,consent_id,created_by)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
         returning id`,
        [title, category, description, altText, objectKey, file.type === "video/mp4" ? "video" : "image", isPublished, sourceType, sourceType === "client_consent" ? consentId : null, context.user.id],
      );
      const row = inserted.rows[0];
      if (!row) throw new Error("PORTFOLIO_INSERT_FAILED");
      await client.query(
        `insert into public.audit_log (actor_id,action,entity_type,entity_id,after_data)
         values ($1,'portfolio.item_created','portfolio_item',$2,$3::jsonb)`,
        [context.user.id, row.id, JSON.stringify({ title, category, is_published: isPublished, media_type: file.type === "video/mp4" ? "video" : "image" })],
      );
      return row;
    });
    return NextResponse.json({ ok: true, id: item.id }, { status: 201 });
  } catch {
    await deletePrivateObject(objectKey).catch(() => undefined);
    return NextResponse.json({ error: "Could not save the portfolio record." }, { status: 500 });
  }
}
