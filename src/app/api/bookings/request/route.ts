import { createHash, randomBytes, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";

import { getNeonAppContext } from "@/lib/auth/neon-context";
import { query, withTransaction } from "@/lib/db/pool";

const itemSchema = z.object({
  serviceId: z.string().uuid(),
  packageId: z.string().uuid(),
  quantity: z.number().int().min(1).max(100),
}).strict();
const daySchema = z.object({
  startsAt: z.string().datetime({ offset: true }),
  endsAt: z.string().datetime({ offset: true }),
  location: z.string().trim().min(3).max(300),
}).strict();
const schema = z.object({
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254),
  phone: z.string().trim().min(7).max(24),
  items: z.array(itemSchema).min(1).max(10),
  eventDays: z.array(daySchema).min(1).max(14),
  notes: z.string().trim().max(3000).default(""),
  subjectIsMinor: z.boolean().default(false),
  guardianName: z.string().trim().max(100).optional(),
  guardianRelationship: z.string().trim().max(80).optional(),
  guardianConfirmed: z.boolean().default(false),
  website: z.string().optional().default(""),
}).strict();

async function resolveCatalogue(items: z.infer<typeof itemSchema>[]) {
  const serviceIds = [...new Set(items.map((item) => item.serviceId))];
  const packageIds = [...new Set(items.map((item) => item.packageId))];
  const [services, packages] = await Promise.all([
    query<{ id: string; name: string; is_published: boolean; default_duration_minutes: number }>(
      "select id,name,is_published,default_duration_minutes from public.services where id=any($1::uuid[])",
      [serviceIds],
    ),
    query<{ id: string; service_id: string; name: string; price_ngn: string; is_active: boolean; duration_minutes: number | null }>(
      "select id,service_id,name,price_ngn,is_active,duration_minutes from public.service_packages where id=any($1::uuid[])",
      [packageIds],
    ),
  ]);
  const serviceMap = new Map(services.rows.map((row) => [row.id, row]));
  const packageMap = new Map(packages.rows.map((row) => [row.id, row]));
  if (serviceMap.size !== serviceIds.length || packageMap.size !== packageIds.length ||
      items.some((item) => !serviceMap.get(item.serviceId)?.is_published ||
        !packageMap.get(item.packageId)?.is_active ||
        packageMap.get(item.packageId)?.service_id !== item.serviceId)) {
    throw new Error("CATALOGUE_UNAVAILABLE");
  }
  return items.map((item) => {
    const service = serviceMap.get(item.serviceId)!;
    const pkg = packageMap.get(item.packageId)!;
    return {
      serviceId: service.id, packageId: pkg.id, serviceName: service.name,
      packageName: pkg.name, unitPriceNgn: Number(pkg.price_ngn),
      durationMinutes: Number(pkg.duration_minutes ?? service.default_duration_minutes ?? 60),
      quantity: item.quantity,
    };
  });
}

export async function POST(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid booking details." }, { status: 400 }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Check the contact details, service lines and event schedule." }, { status: 400 });
  const input = parsed.data;
  if (input.website) return NextResponse.json({ ok: true }, { status: 202 });
  if (input.subjectIsMinor && (!input.guardianConfirmed || !input.guardianName || !input.guardianRelationship)) {
    return NextResponse.json({ error: "A parent or legal guardian must provide their name, relationship and confirmation for a minor." }, { status: 400 });
  }

  const eventDays = input.eventDays.map((day) => ({ startsAt: new Date(day.startsAt), endsAt: new Date(day.endsAt), location: day.location }));
  if (eventDays.some((day) => !Number.isFinite(day.startsAt.getTime()) || !Number.isFinite(day.endsAt.getTime()) ||
      day.startsAt.getTime() < Date.now() + 10 * 60 * 1000 || day.endsAt <= day.startsAt)) {
    return NextResponse.json({ error: "Every event day needs a future start time and an end time after the start." }, { status: 400 });
  }
  const sortedDays = [...eventDays].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  if (sortedDays.some((day, index) => index > 0 && day.startsAt < sortedDays[index - 1].endsAt)) {
    return NextResponse.json({ error: "Event day time windows cannot overlap." }, { status: 400 });
  }

  let serviceLines: Awaited<ReturnType<typeof resolveCatalogue>>;
  try { serviceLines = await resolveCatalogue(input.items); }
  catch (error) {
    if (error instanceof Error && error.message === "CATALOGUE_UNAVAILABLE") return NextResponse.json({ error: "One of the selected service packages is no longer available. Refresh the catalogue." }, { status: 409 });
    return NextResponse.json({ error: "The service catalogue could not be checked." }, { status: 503 });
  }

  const context = await getNeonAppContext();
  const email = input.email.toLowerCase();
  if (context && email !== context.user.email.toLowerCase()) {
    return NextResponse.json({ error: "Use the verified email address on your GTECH account, or sign out to submit a guest request." }, { status: 400 });
  }
  const serviceNames = [...new Set(serviceLines.map((line) => line.serviceName))];
  const daySummary = eventDays.map((day, index) => `Day ${index + 1}: ${day.startsAt.toLocaleString("en-NG", { timeZone: "Africa/Lagos" })} at ${day.location}`).join("; ");

  // Guest requests are structured but do not create a project, reserve a slot or request payment.
  if (!context) {
    const id = randomUUID();
    const accessToken = randomBytes(32).toString("hex");
    const accessTokenHash = createHash("sha256").update(accessToken).digest("hex");
    const accessTokenExpiresAt = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000);
    const reference = "GUEST-" + id.slice(0, 8).toUpperCase();
    try {
      await withTransaction(async (client) => {
        await client.query(
          `insert into public.guest_booking_requests
            (id,reference,full_name,email,phone,service_lines,event_days,notes,
             subject_is_minor,guardian_name,guardian_relationship,guardian_confirmed,access_token_hash,access_token_expires_at)
           values ($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,$8,$9,$10,$11,$12,$13,$14)`,
          [id, reference, input.fullName, email, input.phone, JSON.stringify(serviceLines),
           JSON.stringify(eventDays.map((day) => ({ startsAt: day.startsAt.toISOString(), endsAt: day.endsAt.toISOString(), location: day.location }))),
           input.notes, input.subjectIsMinor, input.subjectIsMinor ? input.guardianName : null,
           input.subjectIsMinor ? input.guardianRelationship : null, input.subjectIsMinor && input.guardianConfirmed,
           accessTokenHash, accessTokenExpiresAt],
        );
        const notices = [
          { recipient_email: email, template_key: "guest_booking_received", payload: { title: "GTECH received your booking request", message: `Your reference is ${reference}. This is a request only; no date is reserved and no payment is due. The team will contact you after reviewing the schedule.` } },
          ...(process.env.GTECH_ADMIN_EMAIL ? [{ recipient_email: process.env.GTECH_ADMIN_EMAIL, template_key: "guest_booking_admin", payload: { title: "New guest booking request", message: `${input.fullName} requested ${serviceNames.join(", ")}. ${daySummary}. Reference ${reference}.` } }] : []),
        ];
        for (const notice of notices) {
          await client.query("insert into public.notification_outbox (recipient_email,template_key,payload) values ($1,$2,$3::jsonb)", [notice.recipient_email, notice.template_key, JSON.stringify(notice.payload)]);
        }
      });
      const accessUrl = `${process.env.NEXT_PUBLIC_SITE_URL || new URL(request.url).origin}/booking/status?token=${accessToken}`;
      return NextResponse.json({ status: "guest_request_received", reference, accessUrl, message: "Your request is with GTECH. No date is reserved and no payment is due yet. The team will contact you to confirm the details." }, { status: 202 });
    } catch {
      return NextResponse.json({ error: "Could not register your booking request. Please try again." }, { status: 503 });
    }
  }

  const projectId = randomUUID();
  const projectRef = "GTECH-" + randomUUID().slice(0, 8).toUpperCase();
  const title = (serviceNames.join(" + ") + " · " + eventDays[0].startsAt.toLocaleDateString("en-NG", { timeZone: "Africa/Lagos" })).slice(0, 180);

  try {
    const result = await withTransaction(async (client) => {
      await client.query("update public.profiles set full_name=$1,phone=$2 where id=$3", [input.fullName, input.phone, context.user.id]);
      await client.query(
        `insert into public.projects
          (id,project_ref,client_id,title,status,client_email,client_phone,client_notes,
           subject_is_minor,guardian_name,guardian_relationship,guardian_confirmed)
         values ($1,$2,$3,$4,'enquiry',$5,$6,$7,$8,$9,$10,$11)`,
        [projectId, projectRef, context.user.id, title, email, input.phone, input.notes,
         input.subjectIsMinor, input.subjectIsMinor ? input.guardianName : null,
         input.subjectIsMinor ? input.guardianRelationship : null, input.subjectIsMinor && input.guardianConfirmed],
      );

      for (const line of serviceLines) {
        await client.query(
          `insert into public.project_services
            (project_id,service_id,package_id,service_name_snapshot,package_name_snapshot,quoted_price_ngn,quantity,details)
           values ($1,$2,$3,$4,$5,$6,$7,$8::jsonb)`,
          [projectId, line.serviceId, line.packageId, line.serviceName, line.packageName, line.unitPriceNgn, line.quantity, JSON.stringify({ client_notes: input.notes })],
        );
      }
      for (const [index, day] of eventDays.entries()) {
        await client.query(
          `insert into public.event_segments
            (project_id,label,starts_at,ends_at,duration_pending,timezone,location_text,client_notes)
           values ($1,$2,$3,$4,true,'Africa/Lagos',$5,$6)`,
          [projectId, "Event day " + (index + 1), day.startsAt, day.endsAt, day.location, input.notes],
        );
      }
      const booking = await client.query<{ id: string }>(
        "insert into public.booking_requests (project_id,status,response_due_at,deposit_required_ngn) values ($1,'pending_request',$2,0) returning id",
        [projectId, new Date(Date.now() + 48 * 60 * 60 * 1000)],
      );
      const bookingId = booking.rows[0]?.id;
      if (!bookingId) throw new Error("BOOKING_REQUEST_FAILED");
      await client.query(
        "insert into public.booking_events (booking_request_id,from_status,to_status,actor_id,reason) values ($1,null,'pending_request',$2,$3)",
        [bookingId, context.user.id, "Client submitted a multi-service or multi-day booking request for management review."],
      );

      const availabilityResult = await client.query<{ result: { available?: boolean } }>(
        "select public.preview_booking_availability($1,$2) as result",
        [context.user.id, projectId],
      );
      const availability = availabilityResult.rows[0]?.result ?? null;
      const available = availability?.available === true;
      if (!available) await client.query("insert into public.booking_waitlist (booking_request_id,project_id) values ($1,$2)", [bookingId, projectId]);

      const message = available
        ? `Your request ${projectRef} has been received. GTECH will review the quote and schedule. No date is reserved and no payment is requested yet.`
        : `Your request ${projectRef} has been received for manual scheduling review. GTECH will review the dates and contact you with availability or alternatives. No date is reserved and no payment is requested yet.`;
      const notices = [
        { recipient_email: email, recipient_user_id: context.user.id, template_key: "booking_request_received", payload: { title: "GTECH received your booking request", message } },
        ...(process.env.GTECH_ADMIN_EMAIL ? [{ recipient_email: process.env.GTECH_ADMIN_EMAIL, recipient_user_id: null, template_key: "booking_request_admin", payload: { title: "New booking request", message: `${input.fullName} requested ${serviceNames.join(", ")}. ${daySummary}. Project ${projectRef}.` } }] : []),
      ];
      for (const notice of notices) {
        await client.query("insert into public.notification_outbox (recipient_email,recipient_user_id,template_key,payload) values ($1,$2,$3,$4::jsonb)", [notice.recipient_email, notice.recipient_user_id, notice.template_key, JSON.stringify(notice.payload)]);
      }
      return { bookingId, availability, available };
    });

    return NextResponse.json({
      status: result.available ? "pending_quote" : "manual_review",
      availability: result.availability,
      projectId, projectRef, bookingRequestId: result.bookingId,
      message: result.available
        ? "Your request has been received. GTECH will review the quote and schedule. No date is reserved and no payment is due yet."
        : "Your request has been added to manual scheduling review. GTECH will contact you with availability or alternatives.",
    }, { status: 202 });
  } catch {
    return NextResponse.json({ error: "Could not register your booking request. Please try again." }, { status: 503 });
  }
}
