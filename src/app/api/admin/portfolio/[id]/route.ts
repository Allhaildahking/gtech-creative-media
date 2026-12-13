import { NextResponse } from "next/server";
import { z } from "zod";

import { getNeonAdminContext } from "@/lib/auth/neon-context";
import { query, withTransaction } from "@/lib/db/pool";
import { assertSafeObjectKey, deletePrivateObject } from "@/lib/storage/r2";

const patchSchema = z.object({
  title: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(1000).optional(),
  category: z.string().trim().min(2).max(60).optional(),
  altText: z.string().trim().min(5).max(240).optional(),
  isPublished: z.boolean().optional(),
}).strict();

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const context = await getNeonAdminContext();
  if (!context) return NextResponse.json({ error: "Director/manager access required." }, { status: 403 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Invalid portfolio item." }, { status: 400 });

  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid update." }, { status: 400 }); }
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success || !Object.keys(parsed.data).length) return NextResponse.json({ error: "No valid portfolio changes supplied." }, { status: 400 });

  try {
    await withTransaction(async (client) => {
      const item = await client.query<{ id: string; source_type: string; consent_id: string | null }>(
        "select id,source_type,consent_id from public.portfolio_items where id=$1 for update",
        [id],
      );
      const row = item.rows[0];
      if (!row) throw new Error("NOT_FOUND");
      if (parsed.data.isPublished === true && row.source_type === "client_consent") {
        const consent = await client.query<{ purpose: string; granted: boolean; withdrawn_at: Date | null }>(
          "select purpose,granted,withdrawn_at from public.media_consents where id=$1",
          [row.consent_id],
        );
        const active = consent.rows[0];
        if (!active || active.purpose !== "portfolio" || !active.granted || active.withdrawn_at) throw new Error("CONSENT_INACTIVE");
      }

      const update = {
        ...(parsed.data.title !== undefined ? { title: parsed.data.title } : {}),
        ...(parsed.data.description !== undefined ? { description: parsed.data.description } : {}),
        ...(parsed.data.category !== undefined ? { category: parsed.data.category } : {}),
        ...(parsed.data.altText !== undefined ? { alt_text: parsed.data.altText } : {}),
        ...(parsed.data.isPublished !== undefined ? { is_published: parsed.data.isPublished } : {}),
      };
      await client.query(
        `update public.portfolio_items
            set title=coalesce($1,title),description=coalesce($2,description),
                category=coalesce($3,category),alt_text=coalesce($4,alt_text),
                is_published=coalesce($5,is_published)
          where id=$6`,
        [parsed.data.title ?? null, parsed.data.description ?? null, parsed.data.category ?? null, parsed.data.altText ?? null, parsed.data.isPublished ?? null, id],
      );
      await client.query(
        `insert into public.audit_log (actor_id,action,entity_type,entity_id,after_data)
         values ($1,'portfolio.item_updated','portfolio_item',$2,$3::jsonb)`,
        [context.user.id, id, JSON.stringify(update)],
      );
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") return NextResponse.json({ error: "Portfolio item not found." }, { status: 404 });
    if (error instanceof Error && error.message === "CONSENT_INACTIVE") return NextResponse.json({ error: "This item cannot be published because its portfolio consent is not active." }, { status: 403 });
    return NextResponse.json({ error: "Could not update portfolio item." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const context = await getNeonAdminContext();
  if (!context) return NextResponse.json({ error: "Director/manager access required." }, { status: 403 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Invalid portfolio item." }, { status: 400 });

  let storagePath: string;
  try {
    const item = await withTransaction(async (client) => {
      const result = await client.query<{ title: string; storage_path: string }>(
        "select title,storage_path from public.portfolio_items where id=$1 for update",
        [id],
      );
      const row = result.rows[0];
      if (!row) throw new Error("NOT_FOUND");
      assertSafeObjectKey(row.storage_path);
      if (!row.storage_path.startsWith("portfolio/")) throw new Error("INVALID_STORAGE_KEY");
      await client.query("delete from public.portfolio_items where id=$1", [id]);
      await client.query(
        `insert into public.audit_log (actor_id,action,entity_type,entity_id,before_data)
         values ($1,'portfolio.item_deleted','portfolio_item',$2,$3::jsonb)`,
        [context.user.id, id, JSON.stringify({ title: row.title, storage_path: row.storage_path })],
      );
      return row;
    });
    storagePath = item.storage_path;
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") return NextResponse.json({ error: "Portfolio item not found." }, { status: 404 });
    return NextResponse.json({ error: "Could not delete portfolio record." }, { status: 500 });
  }

  try {
    await deletePrivateObject(storagePath);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: true, warning: "Record deleted, but the private media file needs cleanup." });
  }
}
