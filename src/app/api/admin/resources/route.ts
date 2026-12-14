import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";

import { getNeonAdminContext } from "@/lib/auth/neon-context";
import { neonAuth } from "@/lib/neon-auth/server";
import { withTransaction } from "@/lib/db/pool";

const staffSchema = z.object({
  kind: z.literal("staff"),
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email(),
  phone: z.string().trim().min(7).max(24),
  title: z.string().trim().min(2).max(100),
  skills: z.array(z.string().trim().min(2).max(60)).min(1).max(20),
  bio: z.string().max(1000).default(""),
}).strict();
const equipmentSchema = z.object({
  kind: z.literal("equipment"),
  name: z.string().trim().min(2).max(100),
  description: z.string().max(1000).default(""),
  skills: z.array(z.string().trim().min(2).max(60)).max(20).default([]),
}).strict();

export async function POST(request: Request) {
  const context = await getNeonAdminContext();
  if (!context) return NextResponse.json({ error: "Director/manager access required." }, { status: 403 });

  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const kind = (body as { kind?: string })?.kind;
  const parsed = z.discriminatedUnion("kind", [staffSchema, equipmentSchema]).safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Check the resource details and required skills." }, { status: 400 });
  const input = parsed.data;

  if (input.kind === "equipment") {
    try {
      const resource = await withTransaction(async (client) => {
        const inserted = await client.query<{ id: string }>(
          "insert into public.resources (kind,name,description,metadata) values ('equipment',$1,$2,'{}'::jsonb) returning id",
          [input.name, input.description],
        );
        const row = inserted.rows[0];
        if (!row) throw new Error("RESOURCE_INSERT_FAILED");
        for (const skill of input.skills) {
          await client.query("insert into public.resource_skills (resource_id,skill) values ($1,$2)", [row.id, skill]);
        }
        await client.query(
          `insert into public.audit_log (actor_id,action,entity_type,entity_id,after_data)
           values ($1,'resource.equipment_created','resource',$2,$3::jsonb)`,
          [context.user.id, row.id, JSON.stringify({ name: input.name, skills: input.skills })],
        );
        return row;
      });
      return NextResponse.json({ ok: true, resourceId: resource.id }, { status: 201 });
    } catch {
      return NextResponse.json({ error: "Could not create equipment resource." }, { status: 500 });
    }
  }

  // Neon Managed Better Auth Admin APIs require the initiating auth user to hold
  // the Managed Better Auth admin role, in addition to the application profile role.
  const email = input.email.toLowerCase();
  const temporaryPassword = randomBytes(32).toString("base64url");
  let userId: string;
  try {
    const adminApi = neonAuth.admin as unknown as {
      createUser: (input: { email: string; password: string; name: string; role: string; data: { phone: string } }) => Promise<{
        data?: { user?: { id: string } };
        error?: { message?: string };
      }>;
    };
    const created = await adminApi.createUser({
      email,
      password: temporaryPassword,
      name: input.name,
      role: "user",
      data: { phone: input.phone },
    });
    const createdUser = created.data?.user;
    if (!createdUser?.id) throw new Error(created.error?.message || "User creation did not return an id.");
    userId = createdUser.id;
  } catch {
    return NextResponse.json({
      error: "Could not invite this staff member. Confirm the signed-in account has Neon Auth's admin role and that this email is not already registered.",
    }, { status: 403 });
  }

  try {
    const resource = await withTransaction(async (client) => {
      await client.query(
        "update public.profiles set full_name=$1,phone=$2,role='staff' where id=$3",
        [input.name, input.phone, userId],
      );
      const inserted = await client.query<{ id: string }>(
        "insert into public.resources (kind,name,description,metadata) values ('staff',$1,$2,$3::jsonb) returning id",
        [input.name, input.title, JSON.stringify({ staff_user_id: userId })],
      );
      const row = inserted.rows[0];
      if (!row) throw new Error("STAFF_RESOURCE_INSERT_FAILED");

      await client.query(
        `insert into public.staff_profiles (user_id,title,bio,is_active,resource_id)
         values ($1,$2,$3,true,$4)
         on conflict (user_id) do update set title=excluded.title,bio=excluded.bio,is_active=true,resource_id=excluded.resource_id`,
        [userId, input.title, input.bio, row.id],
      );
      for (const skill of input.skills) {
        await client.query("insert into public.staff_skills (staff_user_id,skill) values ($1,$2)", [userId, skill]);
        await client.query("insert into public.resource_skills (resource_id,skill) values ($1,$2)", [row.id, skill]);
      }
      await client.query(
        `insert into public.audit_log (actor_id,action,entity_type,entity_id,after_data)
         values ($1,'resource.staff_created','resource',$2,$3::jsonb)`,
        [context.user.id, row.id, JSON.stringify({ staff_user_id: userId, name: input.name, title: input.title, skills: input.skills })],
      );
      await client.query(
        `insert into public.notification_outbox (recipient_email,template_key,payload)
         values ($1,'staff_account_created',$2::jsonb)`,
        [email, JSON.stringify({
          title: "Your GTECH staff account is ready",
          message: "GTECH has created your staff account. Visit the sign-in page and use Forgot password to set your own password. Do not share password-reset links.",
        })],
      );
      return row;
    });
    return NextResponse.json({ ok: true, resourceId: resource.id, staffUserId: userId }, { status: 201 });
  } catch {
    // The auth identity is left as a client account if the business profile transaction fails.
    // It is not granted staff access unless the profile/resource transaction commits.
    return NextResponse.json({ error: "The auth account was created, but staff setup failed. The profile remains a client until management retries." }, { status: 500 });
  }
}
