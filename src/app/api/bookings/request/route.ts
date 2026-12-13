import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { z } from "zod";

import { getNeonAppContext } from "@/lib/auth/neon-context";
import { withTransaction } from "@/lib/db/pool";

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
}).strict();

export async function POST(request: Request) {
  const context = await getNeonAppContext();
  if (!context) return NextResponse.json({ error: "Sign in before submitting a booking request." }, { status: 401 });

  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "Invalid booking details." }, { status: 400 });
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Check the contact details, service lines and event schedule." }, { status: 400 });
  const input = parsed.data;

  if (input.subjectIsMinor && (!input.guardianConfirmed || !input.guardianName || !input.guardianRelationship)) {
    return NextResponse.json({ error: "A parent or legal guardian must provide their name, relationship and confirmation for a minor." }, { status: 400 });
  }

  const eventDays = input.eventDays.map((day) => ({
    startsAt: new Date(day.startsAt),
    endsAt: new Date(day.endsAt),
    location: day.location,
  }));
  if (eventDays.some((day) => !Number.isFinite(day.startsAt.getTime()) || !Number.isFinite(day.endsAt.getTime()) ||
      day.startsAt.getTime() < Date.now() + 10 * 60 * 1000 || day.endsAt <= day.startsAt)) {
    return NextResponse.json({ error: "Every event day needs a future start time and an end time after the start." }, { status: 400 });
  }
  const sortedDays = [...eventDays].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  if (sortedDays.some((day, index) => index > 0 && day.startsAt < sortedDays[index - 1].endsAt)) {
    return NextResponse.json({ error: "Event day time windows cannot overlap. Add separate event days with non-overlapping times." }, { status: 400 });
  }

  const projectId = randomUUID();
  const projectRef = "GTECH-" + randomUUID().slice(0, 8).toUpperCase();
  try {
    const result = await withTransaction(async (client) => {
      const selected = await client.query<{
        service_id: string; service_name: string; package_id: string;
        package_name: string; price_ngn: string; is_starting_price: boolean; quantity: number;
      }>(
        `select s.id as service_id,s.name as service_name,p.id as package_id,p.name as package_name,
                p.price_ngn,p.is_starting_price,requested.quantity
           from jsonb_to_recordset($1::jsonb) as requested("serviceId" uuid,"packageId" uuid,quantity integer)
           join public.services s on s.id=requested."serviceId" and s.is_published=true
           join public.service_packages p on p.id=requested."packageId" and p.service_id=s.id and p.is_active=true`,
        [JSON.stringify(input.items)],
      );
      if (selected.rows.length !== input.items.length) throw new Error("SERVICE_SELECTION_INVALID");

      await client.query(
        `update public.profiles set full_name=$1,phone=$2,updated_at=now() where id=$3`,
        [input.fullName, input.phone, context.user.id],
      );
      const serviceNames = [...new Set(selected.rows.map((line) => line.service_name))];
      const title = (serviceNames.join(" + ") + " · " +
        eventDays[0].startsAt.toLocaleDateString("en-NG", { timeZone: "Africa/Lagos" })).slice(0, 180);

      await client.query(
        `insert into public.projects
          (id,project_ref,client_id,title,status,client_email,client_phone,client_notes,
           subject_is_minor,guardian_name,guardian_relationship,guardian_confirmed)
         values ($1,$2,$3,$4,'enquiry',$5,$6,$7,$8,$9,$10,$11)`,
        [
          projectId, projectRef, context.user.id, title, input.email.toLowerCase(), input.phone,
          input.notes, input.subjectIsMinor,
          input.subjectIsMinor ? input.guardianName : null,
          input.subjectIsMinor ? input.guardianRelationship : null,
          input.subjectIsMinor && input.guardianConfirmed,
        ],
      );

      for (const line of selected.rows) {
        await client.query(
          `insert into public.project_services
            (project_id,service_id,package_id,service_name_snapshot,package_name_snapshot,quoted_price_ngn,quantity,details)
           values ($1,$2,$3,$4,$5,$6,$7,$8::jsonb)`,
          [
            projectId,line.service_id,line.package_id,line.service_name,line.package_name,
            Number(line.price_ngn),line.quantity,
            JSON.stringify({ client_notes: input.notes, price_is_starting_price: line.is_starting_price }),
          ],
        );
      }

      for (let index = 0; index < eventDays.length; index++) {
        const day = eventDays[index];
        await client.query(
          `insert into public.event_segments
            (project_id,label,starts_at,ends_at,duration_pending,timezone,location_text,client_notes)
           values ($1,$2,$3,$4,true,'Africa/Lagos',$5,$6)`,
          [projectId, "Event day " + (index + 1), day.startsAt.toISOString(), day.endsAt.toISOString(), day.location, input.notes],
        );
      }

      const bookingResult = await client.query<{ id: string }>(
        `insert into public.booking_requests(project_id,status,response_due_at,deposit_required_ngn)
         values ($1,'pending_request',now()+interval '48 hours',0) returning id`,
        [projectId],
      );
      const bookingId = bookingResult.rows[0]?.id;
      if (!bookingId) throw new Error("BOOKING_REQUEST_CREATE_FAILED");

      await client.query(
        `insert into public.booking_events(booking_request_id,from_status,to_status,actor_id,reason)
         values ($1,null,'pending_request',$2,$3)`,
        [bookingId, context.user.id, "Client submitted a multi-service or multi-day booking request for management review."],
      );

      let availability: Record<string, unknown> | null = null;
      try {
        const preview = await client.query<{ availability: Record<string, unknown> }>(
          "select public.preview_booking_availability($1,$2) as availability",
          [context.user.id, projectId],
        );
        availability = preview.rows[0]?.availability ?? null;
      } catch {
        // A preview failure never blocks the enquiry; management still reviews it manually.
      }
      const availabilityConfirmed = availability?.available === true;
      if (!availabilityConfirmed) {
        await client.query(
          "insert into public.booking_waitlist(booking_request_id,project_id) values ($1,$2) on conflict (booking_request_id) do nothing",
          [bookingId, projectId],
        );
      }

      const daySummary = eventDays.map((day, index) =>
        "Day " + (index + 1) + ": " + day.startsAt.toLocaleString("en-NG", { timeZone: "Africa/Lagos" }) + " at " + day.location,
      ).join("; ");
      const message = availabilityConfirmed
        ? "Your request " + projectRef + " has been received. The requested windows currently appear to have the required resources; GTECH will still confirm the quote and final schedule. No date is reserved and no payment is requested yet."
        : "Your request " + projectRef + " has been received for manual scheduling review. GTECH will review the requested dates and contact you with availability or alternatives. Your request has been added to the availability waitlist. No date is reserved and no payment is requested yet.";

      await client.query(
        `insert into public.notification_outbox(recipient_email,recipient_user_id,template_key,payload)
         values ($1,$2,'booking_request_received',$3::jsonb)`,
        [input.email.toLowerCase(), context.user.id, JSON.stringify({ title: "GTECH received your booking request", message })],
      );
      if (process.env.GTECH_ADMIN_EMAIL) {
        await client.query(
          `insert into public.notification_outbox(recipient_email,template_key,payload)
           values ($1,'booking_request_admin',$2::jsonb)`,
          [process.env.GTECH_ADMIN_EMAIL, JSON.stringify({
            title: "New booking request",
            message: input.fullName + " requested " + serviceNames.join(", ") + ". " + daySummary + ". Project " + projectRef + ".",
          })],
        );
      }

      return { bookingId, availability, availabilityConfirmed, serviceNames, message };
    });

    return NextResponse.json({
      status: result.availabilityConfirmed ? "pending_quote" : "manual_review",
      availability: result.availability,
      projectId,
      projectRef,
      bookingRequestId: result.bookingId,
      message: result.message,
    }, { status: 202 });
  } catch (error) {
    if (error instanceof Error && error.message === "SERVICE_SELECTION_INVALID") {
      return NextResponse.json({ error: "One of the selected service packages is no longer available. Refresh the catalogue and try again." }, { status: 409 });
    }
    return NextResponse.json({ error: "Could not register your booking request. Please retry." }, { status: 500 });
  }
}
