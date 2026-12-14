import { getNeonAppContext } from "@/lib/auth/neon-context";
import { query } from "@/lib/db/pool";

function esc(value: unknown) {
  const map: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return String(value ?? "").replace(/[&<>"']/g, (char) => map[char] ?? char);
}
type InvoiceLine = { description?: string; quantity?: number; unitPriceNgn?: number };

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const context = await getNeonAppContext();
  if (!context) return new Response("Sign in required.", { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Invoice not found.", { status: 404 });

  const invoiceResult = await query<{
    id: string; project_id: string; invoice_number: string; status: string; currency: string;
    subtotal_ngn: string; discount_ngn: string; tax_ngn: string; total_ngn: string;
    deposit_required_ngn: string; due_at: Date | null; lines_snapshot: unknown;
    business_details_snapshot: unknown; issued_at: Date | null; project_ref: string;
    project_title: string; client_email: string | null; client_phone: string | null;
  }>(
    `select i.id,i.project_id,i.invoice_number,i.status,i.currency,i.subtotal_ngn,i.discount_ngn,
            i.tax_ngn,i.total_ngn,i.deposit_required_ngn,i.due_at,i.lines_snapshot,
            i.business_details_snapshot,i.issued_at,p.project_ref,p.title as project_title,
            p.client_email,p.client_phone
       from public.invoices i
       join public.projects p on p.id=i.project_id
      where i.id=$1 and p.client_id=$2
      limit 1`,
    [id, context.user.id],
  );
  const invoice = invoiceResult.rows[0];
  if (!invoice) return new Response("Invoice not found.", { status: 404 });

  const allocationResult = await query<{ paid: string }>(
    `select coalesce(sum(pa.amount_ngn),0)::text as paid
       from public.payment_allocations pa
       join public.payment_transactions pt on pt.id=pa.payment_id
      where pa.invoice_id=$1 and pt.status='succeeded'`,
    [invoice.id],
  );
  const paid = Number(allocationResult.rows[0]?.paid ?? 0);
  const balance = Math.max(0, Number(invoice.total_ngn) - paid);
  const lines = (Array.isArray(invoice.lines_snapshot) ? invoice.lines_snapshot : []) as InvoiceLine[];
  const business = (invoice.business_details_snapshot ?? {}) as Record<string, unknown>;
  const rows = lines.map((line) =>
    "<tr><td>" + esc(line.description) + "</td><td class='num'>" + Number(line.quantity ?? 1).toLocaleString("en-NG") +
    "</td><td class='num'>₦" + Number(line.unitPriceNgn ?? 0).toLocaleString("en-NG", { minimumFractionDigits: 2 }) +
    "</td><td class='num'>₦" + (Number(line.quantity ?? 1) * Number(line.unitPriceNgn ?? 0)).toLocaleString("en-NG", { minimumFractionDigits: 2 }) + "</td></tr>",
  ).join("");
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(invoice.invoice_number)} · GTECH</title><style>body{font-family:Arial,sans-serif;background:#f4f4f2;color:#171717;margin:0;padding:30px}.sheet{max-width:820px;margin:20px auto;background:#fff;padding:42px;border:1px solid #ddd}.top{display:flex;justify-content:space-between;gap:20px;flex-wrap:wrap}.muted{color:#666}.gold{color:#94713a;letter-spacing:3px;font-size:12px}.row{display:flex;justify-content:space-between;gap:20px;padding:10px 0;border-bottom:1px solid #eee}table{width:100%;border-collapse:collapse;margin-top:28px}th,td{text-align:left;padding:12px 8px;border-bottom:1px solid #eee;font-size:13px}.num{text-align:right;white-space:nowrap}.totals{max-width:360px;margin:25px 0 0 auto}.grand{font-size:24px;font-weight:bold}.balance{font-size:18px;font-weight:bold;color:#94713a}button{padding:12px 18px;background:#171717;color:white;border:0;border-radius:6px;cursor:pointer}@media print{body{background:#fff;padding:0}.sheet{margin:0 auto;border:0}button{display:none}}</style></head><body><article class="sheet"><div class="top"><div><p class="gold">GTECH CREATIVE MEDIA</p><h1>Invoice</h1><p class="muted">${esc(business.business_name ?? "GTECH Creative Media")}</p></div><div><h2>${esc(invoice.invoice_number)}</h2><p class="muted">Issued: ${esc(invoice.issued_at ? new Date(invoice.issued_at).toLocaleDateString("en-NG", { timeZone: "Africa/Lagos" }) : "—")}</p><p class="muted">Status: ${esc(invoice.status.replaceAll("_", " "))}</p><p class="muted">Due: ${esc(invoice.due_at ? new Date(invoice.due_at).toLocaleDateString("en-NG", { timeZone: "Africa/Lagos" }) : "As agreed")}</p></div></div><hr style="border:0;border-top:1px solid #ddd;margin:28px 0"><div class="row"><span class="muted">Bill to</span><strong>${esc(context.profile.full_name ?? context.user.name)}</strong></div><div class="row"><span class="muted">Email</span><strong>${esc(invoice.client_email ?? context.user.email)}</strong></div><div class="row"><span class="muted">Project</span><strong>${esc(invoice.project_ref)} · ${esc(invoice.project_title)}</strong></div><table><thead><tr><th>Description</th><th class="num">Qty</th><th class="num">Unit price</th><th class="num">Amount</th></tr></thead><tbody>${rows}</tbody></table><div class="totals"><div class="row"><span>Subtotal</span><strong>₦${Number(invoice.subtotal_ngn).toLocaleString("en-NG", { minimumFractionDigits: 2 })}</strong></div><div class="row"><span>Discount</span><strong>−₦${Number(invoice.discount_ngn).toLocaleString("en-NG", { minimumFractionDigits: 2 })}</strong></div><div class="row"><span>Tax</span><strong>₦${Number(invoice.tax_ngn).toLocaleString("en-NG", { minimumFractionDigits: 2 })}</strong></div><div class="row grand"><span>Total</span><strong>₦${Number(invoice.total_ngn).toLocaleString("en-NG", { minimumFractionDigits: 2 })}</strong></div><div class="row"><span>60% booking deposit</span><strong>₦${Number(invoice.deposit_required_ngn).toLocaleString("en-NG", { minimumFractionDigits: 2 })}</strong></div><div class="row"><span>Payments allocated</span><strong>₦${paid.toLocaleString("en-NG", { minimumFractionDigits: 2 })}</strong></div><div class="row balance"><span>Outstanding balance</span><strong>₦${balance.toLocaleString("en-NG", { minimumFractionDigits: 2 })}</strong></div></div><p class="muted" style="line-height:1.6;margin-top:32px">A booking is confirmed only after the required 60% deposit is verified and GTECH approves the schedule. Final media is released after the full outstanding balance is settled.</p><button onclick="window.print()">Print / Save as PDF</button></article></body></html>`;
  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "private, no-store",
      "content-disposition": "inline; filename=" + invoice.invoice_number + ".html",
    },
  });
}
