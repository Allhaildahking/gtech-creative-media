import { getNeonAppContext } from "@/lib/auth/neon-context";
import { query } from "@/lib/db/pool";

function esc(value: unknown) {
  const map: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return String(value ?? "").replace(/[&<>"']/g, (char) => map[char] ?? char);
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const context = await getNeonAppContext();
  if (!context) return new Response("Sign in required.", { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Receipt not found.", { status: 404 });

  const result = await query<{
    receipt_number: string; amount_ngn: string; currency: string;
    details_snapshot: Record<string, unknown>; issued_at: Date;
  }>(
    `select r.receipt_number,r.amount_ngn,r.currency,r.details_snapshot,r.issued_at
       from public.payment_receipts r
       join public.projects p on p.id=r.project_id
      where r.id=$1 and p.client_id=$2
      limit 1`,
    [id, context.user.id],
  );
  const receipt = result.rows[0];
  if (!receipt) return new Response("Receipt not found.", { status: 404 });
  const details = (receipt.details_snapshot ?? {}) as Record<string, unknown>;
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(receipt.receipt_number)} · GTECH</title><style>body{font-family:Arial,sans-serif;background:#f4f4f2;color:#171717;margin:0;padding:30px}.receipt{max-width:680px;margin:30px auto;background:#fff;padding:42px;border:1px solid #ddd}.muted{color:#666}.row{display:flex;justify-content:space-between;gap:20px;padding:13px 0;border-bottom:1px solid #eee}.total{font-size:28px;font-weight:bold;color:#94713a}@media print{body{background:#fff;padding:0}.receipt{margin:0 auto;border:0}}button{padding:12px 18px;background:#171717;color:white;border:0;border-radius:6px;cursor:pointer}@media print{button{display:none}}</style></head><body><article class="receipt"><p style="letter-spacing:3px;color:#94713a;font-size:12px">GTECH CREATIVE MEDIA</p><h1>Payment receipt</h1><p class="muted">Receipt no. ${esc(receipt.receipt_number)}</p><div class="row"><span>Client</span><strong>${esc(details.client_name)}</strong></div><div class="row"><span>Project</span><strong>${esc(details.project_ref)} · ${esc(details.project_title)}</strong></div><div class="row"><span>Invoice</span><strong>${esc(details.invoice_number || "—")}</strong></div><div class="row"><span>Payment method</span><strong>${esc(details.payment_method)}</strong></div><div class="row"><span>Reference</span><strong>${esc(details.payment_reference || "—")}</strong></div><div class="row"><span>Received</span><strong>${esc(new Date(receipt.issued_at).toLocaleString("en-NG", { timeZone: "Africa/Lagos" }))}</strong></div><p class="muted" style="margin-top:30px">Amount received</p><p class="total">${esc(receipt.currency)} ${Number(receipt.amount_ngn).toLocaleString("en-NG", { minimumFractionDigits: 2 })}</p><p class="muted">This receipt confirms that GTECH Creative Media has verified and recorded the payment shown above.</p><button onclick="window.print()">Print / Save as PDF</button></article></body></html>`;
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "private, no-store" } });
}
