import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";

import { withTransaction } from "@/lib/db/pool";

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
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Please submit a valid form." }, { status: 400 }); }
  const parsed = enquirySchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Please check your details and try again." }, { status: 400 });
  if (parsed.data.website) return NextResponse.json({ ok: true }, { status: 201 });

  const id = randomUUID();
  const reference = `ENQ-${id.slice(0, 8).toUpperCase()}`;
  const email = parsed.data.email.toLowerCase();

  try {
    await withTransaction(async (client) => {
      await client.query(
        `insert into public.enquiries
          (id,reference,full_name,email,phone,service_interest,message,preferred_date,marketing_opt_in,source)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,'website')`,
        [id, reference, parsed.data.fullName, email, parsed.data.phone, parsed.data.serviceInterest, parsed.data.message, parsed.data.preferredDate || null, parsed.data.marketingOptIn],
      );
      const notices = [
        {
          recipient_email: email,
          template_key: "enquiry_received",
          payload: { title: "We've received your enquiry", message: `Your reference is ${reference}. The GTECH team will review your brief and contact you.` },
        },
        ...(process.env.GTECH_ADMIN_EMAIL ? [{
          recipient_email: process.env.GTECH_ADMIN_EMAIL,
          template_key: "new_enquiry_admin",
          payload: { title: "New website enquiry", message: `${parsed.data.fullName} asked about ${parsed.data.serviceInterest}. Reference: ${reference}. Email: ${email}. Phone: ${parsed.data.phone}.` },
        }] : []),
      ];
      for (const notice of notices) {
        await client.query(
          "insert into public.notification_outbox (recipient_email,template_key,payload) values ($1,$2,$3::jsonb)",
          [notice.recipient_email, notice.template_key, JSON.stringify(notice.payload)],
        );
      }
    });
    return NextResponse.json({ ok: true, reference, message: "Your enquiry has been received. The GTECH team will get back to you." }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "We couldn't send your enquiry just now. Please try again or contact us on Instagram." }, { status: 503 });
  }
}
