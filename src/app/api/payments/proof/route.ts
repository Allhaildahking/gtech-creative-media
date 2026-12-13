import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";

import { getNeonAppContext } from "@/lib/auth/neon-context";
import { query, withTransaction } from "@/lib/db/pool";
import { uploadPrivateObject, deletePrivateObject } from "@/lib/storage/r2";

const allowedTypes = ["image/jpeg", "image/png", "application/pdf"];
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
  try { form = await request.formData(); } catch { return NextResponse.json({ error: "Invalid upload." }, { status: 400 }); }
  const invoiceId = String(form.get("invoiceId") || "");
  const amount = Number(form.get("amountNgn"));
  const file = form.get("proof");

  if (!/^[0-9a-f-]{36}$/i.test(invoiceId) || !Number.isFinite(amount) || amount <= 0 || !(file instanceof File)) {
    return NextResponse.json({ error: "Invoice, amount and proof file are required." }, { status: 400 });
  }
  if (file.size > 15 * 1024 * 1024 || !allowedTypes.includes(file.type)) {
    return NextResponse.json({ error: "Proof must be a JPG, PNG or PDF no larger than 15 MB." }, { status: 400 });
  }

  const fileBytes = new Uint8Array(await file.arrayBuffer());
  if (!matchesFileSignature(file.type, fileBytes)) return NextResponse.json({ error: "The file content does not match its declared JPG, PNG or PDF type." }, { status: 400 });

  const invoice = await query<{ id: string; project_id: string; total_ngn: string; status: string; client_email: string | null }>(
    `select i.id,i.project_id,i.total_ngn,i.status,p.client_email
       from public.invoices i join public.projects p on p.id=i.project_id
      where i.id=$1 and p.client_id=$2 limit 1`,
    [invoiceId, context.user.id],
  );
  const row = invoice.rows[0];
  if (!row || ["void", "draft"].includes(row.status)) return NextResponse.json({ error: "Invoice not found." }, { status: 404 });

  const allocations = await query<{ paid: string }>(
    `select coalesce(sum(pa.amount_ngn),0)::text as paid
       from public.payment_allocations pa
       join public.payment_transactions pt on pt.id=pa.payment_id
      where pa.invoice_id=$1 and pt.status='succeeded'`,
    [invoiceId],
  );
  const paid = Number(allocations.rows[0]?.paid ?? 0);
  if (amount > Number(row.total_ngn) - paid + 0.001) return NextResponse.json({ error: "Amount exceeds the remaining invoice balance." }, { status: 409 });

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-100);
  const objectKey = `payment-proofs/${context.user.id}/${randomUUID()}-${safeName}`;
  try {
    await uploadPrivateObject({ key: objectKey, body: fileBytes, contentType: file.type });
  } catch {
    return NextResponse.json({ error: "Could not securely upload your proof. Please retry." }, { status: 503 });
  }

  try {
    const payment = await withTransaction(async (client) => {
      const inserted = await client.query<{ id: string }>(
        `insert into public.payment_transactions
          (project_id,invoice_id,provider,amount_ngn,status,is_manual,proof_object_key)
         values ($1,$2,'bank_transfer',$3,'pending',true,$4)
         returning id`,
        [row.project_id, invoiceId, amount, objectKey],
      );
      const paymentRow = inserted.rows[0];
      if (!paymentRow) throw new Error("PAYMENT_INSERT_FAILED");
      const notices = [
        { email: row.client_email ?? context.user.email, userId: context.user.id, key: "payment_proof_received", payload: { title: "Your transfer proof was received", message: "GTECH will verify the transfer before crediting your invoice." } },
        ...(process.env.GTECH_ADMIN_EMAIL ? [{ email: process.env.GTECH_ADMIN_EMAIL, userId: null, key: "payment_proof_admin", payload: { title: "Bank transfer needs verification", message: `A client submitted payment evidence for invoice ${invoiceId}. Amount: NGN ${amount.toLocaleString("en-NG")}.` } }] : []),
      ];
      for (const notice of notices) {
        if (!notice.email) continue;
        await client.query(
          "insert into public.notification_outbox (recipient_email,recipient_user_id,template_key,payload) values ($1,$2,$3,$4::jsonb)",
          [notice.email, notice.userId, notice.key, JSON.stringify(notice.payload)],
        );
      }
      return paymentRow;
    });
    return NextResponse.json({ ok: true, paymentId: payment.id, message: "Transfer evidence received. GTECH will verify the transfer before crediting your invoice." }, { status: 201 });
  } catch {
    await deletePrivateObject(objectKey).catch(() => undefined);
    return NextResponse.json({ error: "Could not register your payment evidence." }, { status: 500 });
  }
}
