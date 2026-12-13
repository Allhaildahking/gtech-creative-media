import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getNeonAppContext } from "@/lib/auth/neon-context";
import { query, withTransaction } from "@/lib/db/pool";
import { uploadPrivateObject, deletePrivateObject } from "@/lib/storage/r2";

const allowedTypes = ["image/jpeg", "image/png", "application/pdf"] as const;

function matchesFileSignature(type: string, bytes: Uint8Array) {
  if (type === "image/jpeg") return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (type === "image/png") return bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a;
  if (type === "application/pdf") return bytes.length >= 5 && String.fromCharCode(...bytes.slice(0, 5)) === "%PDF-";
  return false;
}

export async function POST(request: Request) {
  const context = await getNeonAppContext();
  if (!context) return NextResponse.json({ error: "Sign in to submit transfer evidence." }, { status: 401 });

  let form: FormData;
  try { form = await request.formData(); } catch {
    return NextResponse.json({ error: "Invalid upload." }, { status: 400 });
  }

  const invoiceId = String(form.get("invoiceId") || "");
  const amount = Number(form.get("amountNgn"));
  const file = form.get("proof");
  if (!/^[0-9a-f-]{36}$/i.test(invoiceId) || !Number.isFinite(amount) || amount <= 0 || !(file instanceof File)) {
    return NextResponse.json({ error: "Invoice, amount and proof file are required." }, { status: 400 });
  }
  if (file.size > 15 * 1024 * 1024 || !allowedTypes.includes(file.type as (typeof allowedTypes)[number])) {
    return NextResponse.json({ error: "Proof must be a JPG, PNG or PDF no larger than 15 MB." }, { status: 400 });
  }

  const invoiceResult = await query<{
    id: string; project_id: string; total_ngn: string; status: string; client_email: string | null;
  }>(
    `select i.id, i.project_id, i.total_ngn, i.status, p.client_email
       from public.invoices i
       join public.projects p on p.id = i.project_id
      where i.id = $1 and p.client_id = $2
      limit 1`,
    [invoiceId, context.user.id],
  );
  const invoice = invoiceResult.rows[0];
  if (!invoice || !["issued", "part_paid"].includes(invoice.status)) {
    return NextResponse.json({ error: "A current invoice for your account is required." }, { status: 404 });
  }

  const balanceResult = await query<{ paid_ngn: string }>(
    "select coalesce(sum(amount_ngn),0)::text as paid_ngn from public.payment_allocations where invoice_id = $1",
    [invoiceId],
  );
  const outstanding = Math.max(0, Number(invoice.total_ngn) - Number(balanceResult.rows[0]?.paid_ngn ?? 0));
  if (amount > outstanding + 0.005) {
    return NextResponse.json({ error: "The submitted amount is greater than the invoice balance." }, { status: 400 });
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!matchesFileSignature(file.type, bytes)) {
    return NextResponse.json({ error: "The file content does not match its declared JPG, PNG or PDF type." }, { status: 400 });
  }

  const extension = file.type === "image/jpeg" ? "jpg" : file.type === "image/png" ? "png" : "pdf";
  const objectKey = `projects/${invoice.project_id}/payment-proofs/${randomUUID()}.${extension}`;
  try {
    const stored = await uploadPrivateObject({ key: objectKey, body: bytes, contentType: file.type });
    const paymentId = await withTransaction(async (client) => {
      const inserted = await client.query<{ id: string }>(
        `insert into public.payment_transactions
          (project_id, invoice_id, provider, amount_ngn, status, is_manual, proof_object_key)
         values ($1,$2,'bank_transfer',$3,'pending',true,$4)
         returning id`,
        [invoice.project_id, invoiceId, amount, stored.key],
      );
      const id = inserted.rows[0]?.id;
      if (!id) throw new Error("Payment evidence could not be registered.");

      await client.query(
        `insert into public.notification_outbox
          (recipient_email,recipient_user_id,template_key,payload)
         values ($1,$2,'payment_proof_received',$3::jsonb)`,
        [invoice.client_email ?? context.user.email, context.user.id, JSON.stringify({
          title: "Your transfer proof was received",
          message: "GTECH will verify the transfer before crediting your invoice.",
        })],
      );
      if (process.env.GTECH_ADMIN_EMAIL) {
        await client.query(
          `insert into public.notification_outbox
            (recipient_email,template_key,payload)
           values ($1,'payment_proof_admin',$2::jsonb)`,
          [process.env.GTECH_ADMIN_EMAIL, JSON.stringify({
            title: "Bank transfer needs verification",
            message: `A client submitted evidence for invoice ${invoiceId}. Amount: NGN ${amount.toLocaleString("en-NG")}.`,
          })],
        );
      }
      await client.query(
        `insert into public.audit_log (actor_id,action,entity_type,entity_id,after_data)
         values ($1,'finance.payment_proof_submitted','payment_transaction',$2,$3::jsonb)`,
        [context.user.id, id, JSON.stringify({ invoice_id: invoiceId, amount_ngn: amount })],
      );
      return id;
    });

    return NextResponse.json({
      ok: true,
      paymentId,
      message: "Transfer evidence received. GTECH will verify the transfer before crediting your invoice.",
    }, { status: 201 });
  } catch {
    await deletePrivateObject(objectKey).catch(() => undefined);
    return NextResponse.json({ error: "Could not securely register your proof. Please retry." }, { status: 503 });
  }
}
