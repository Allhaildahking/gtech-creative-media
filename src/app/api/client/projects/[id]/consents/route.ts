import { NextResponse } from "next/server";
import { z } from "zod";

import { getNeonAppContext } from "@/lib/auth/neon-context";
import { withTransaction } from "@/lib/db/pool";

const schema = z.object({
  purpose: z.enum(["website", "social_media", "advertising", "portfolio"]),
  granted: z.boolean(),
  subjectIsMinor: z.boolean().default(false),
  guardianName: z.string().trim().max(100).optional(),
  guardianRelationship: z.string().trim().max(80).optional(),
  guardianConfirmed: z.boolean().default(false),
  evidenceNote: z.string().max(1000).default(""),
}).strict();

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const context = await getNeonAppContext();
  if (!context) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Project not found." }, { status: 404 });

  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid consent details." }, { status: 400 }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid consent selection." }, { status: 400 });
  if (parsed.data.granted && parsed.data.subjectIsMinor &&
      (!parsed.data.guardianConfirmed || !parsed.data.guardianName || !parsed.data.guardianRelationship)) {
    return NextResponse.json({ error: "A parent or legal guardian must provide their name, relationship and confirmation for a minor." }, { status: 400 });
  }

  try {
    const result = await withTransaction(async (client) => {
      const project = await client.query(
        "select id from public.projects where id=$1 and client_id=$2 for update",
        [id, context.user.id],
      );
      if (!project.rows[0]) throw new Error("PROJECT_NOT_FOUND");

      if (!parsed.data.granted) {
        const active = await client.query<{ id: string }>(
          `select id from public.media_consents
            where project_id=$1 and client_id=$2 and purpose=$3 and granted=true and withdrawn_at is null
            for update`,
          [id, context.user.id, parsed.data.purpose],
        );
        if (active.rows.length) {
          await client.query(
            "update public.media_consents set granted=false,withdrawn_at=now(),evidence_note=$1 where id = any($2::uuid[]) and client_id=$3",
            [parsed.data.evidenceNote, active.rows.map((row) => row.id), context.user.id],
          );
        } else {
          await client.query(
            `insert into public.media_consents
              (project_id,client_id,purpose,granted,granted_at,withdrawn_at,subject_is_minor,guardian_name,guardian_relationship,guardian_confirmed,evidence_note)
             values ($1,$2,$3,false,null,now(),$4,null,null,false,$5)`,
            [id, context.user.id, parsed.data.purpose, parsed.data.subjectIsMinor, parsed.data.evidenceNote],
          );
        }
        return "withdrawn";
      }

      await client.query(
        `insert into public.media_consents
          (project_id,client_id,purpose,granted,granted_at,withdrawn_at,subject_is_minor,guardian_name,guardian_relationship,guardian_confirmed,evidence_note)
         values ($1,$2,$3,true,now(),null,$4,$5,$6,$7,$8)`,
        [
          id, context.user.id, parsed.data.purpose, parsed.data.subjectIsMinor,
          parsed.data.guardianName ?? null, parsed.data.guardianRelationship ?? null,
          parsed.data.guardianConfirmed, parsed.data.evidenceNote,
        ],
      );
      return "granted";
    });

    return result === "withdrawn"
      ? NextResponse.json({ ok: true, message: "Your permission has been withdrawn. GTECH will stop future promotional use, and related portfolio items are automatically unpublished." })
      : NextResponse.json({ ok: true, message: "Your permission has been recorded." }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "PROJECT_NOT_FOUND") return NextResponse.json({ error: "Project not found." }, { status: 404 });
    return NextResponse.json({ error: "Could not save your permission choice." }, { status: 500 });
  }
}
