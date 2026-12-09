import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";

const enquirySchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254),
  phone: z.string().trim().min(7).max(24),
  serviceInterest: z.string().trim().min(2).max(120),
  message: z.string().trim().min(15).max(3000),
  preferredDate: z.string().optional().nullable(),
  marketingOptIn: z.boolean().default(false),
  website: z.string().optional().default(""),
}).strict();

export async function POST(request: Request) {
  let body: unknown;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Please submit a valid form." }, { status: 400 }); }

  const parsed = enquirySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Please check your details and try again." }, { status: 400 });
  }

  // Honeypot: return a generic success response without storing bot submissions.
  if (parsed.data.website) return NextResponse.json({ ok: true }, { status: 201 });

  try {
    const id = randomUUID();
    const reference = `ENQ-${id.slice(0, 8).toUpperCase()}`;
    const admin = createAdminClient();
    const { error } = await admin.from("enquiries").insert({
      reference,
      full_name: parsed.data.fullName,
      email: parsed.data.email.toLowerCase(),
      phone: parsed.data.phone,
      service_interest: parsed.data.serviceInterest,
      message: parsed.data.message,
      preferred_date: parsed.data.preferredDate || null,
      marketing_opt_in: parsed.data.marketingOptIn,
      source: "website",
    });
    if (error) throw error;
    const notices = [
      { recipient_email: parsed.data.email.toLowerCase(), template_key: "enquiry_received", payload: { title: "We've received your enquiry", message: "Your reference is "+reference+". The GTECH team will review your brief and contact you." } },
      ...(process.env.GTECH_ADMIN_EMAIL ? [{ recipient_email: process.env.GTECH_ADMIN_EMAIL, template_key: "new_enquiry_admin", payload: { title: "New website enquiry", message: parsed.data.fullName+" asked about "+parsed.data.serviceInterest+". Reference: "+reference+". Email: "+parsed.data.email+". Phone: "+parsed.data.phone+"." } }] : []),
    ];
    await admin.from("notification_outbox").insert(notices);
    return NextResponse.json({ ok: true, reference, message: "Your enquiry has been received. The GTECH team will get back to you." }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "We couldn't send your enquiry just now. Please try again or contact us on Instagram." }, { status: 503 });
  }
}
