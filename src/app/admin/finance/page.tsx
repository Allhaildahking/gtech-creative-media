import Link from "next/link";
import {redirect} from "next/navigation";
import {getNeonFinanceContext} from "@/lib/auth/neon-context";
import {query} from "@/lib/db/pool";
import PaymentRecorder from "./payment-recorder";
import PendingPayment from "./pending-payment";
export const dynamic="force-dynamic";
export default async function FinancePage(){
 const context=await getNeonFinanceContext();if(!context)redirect("/admin");
 const [invoices,payments,receipts]=await Promise.all([
  query<{id:string;invoice_number:string;project_id:string;total_ngn:string;status:string;deposit_required_ngn:string}>("select id,invoice_number,project_id,total_ngn,status,deposit_required_ngn from public.invoices order by created_at desc limit 100"),
  query<{id:string;invoice_id:string|null;project_id:string;provider:string;amount_ngn:string;status:string;proof_object_key:string|null;created_at:Date}>("select id,invoice_id,project_id,provider,amount_ngn,status,proof_object_key,created_at from public.payment_transactions order by created_at desc limit 100"),
  query<{id:string;receipt_number:string;amount_ngn:string;issued_at:Date}>("select id,receipt_number,amount_ngn,issued_at from public.payment_receipts order by issued_at desc limit 100")
 ]);
 return <main className="shell" style={{minHeight:"100vh",padding:"30px 0 80px"}}><div className="container"><Link href="/admin" className="gold">← Management</Link><h1 style={{fontSize:44,margin:"26px 0 8px"}}>Finance desk</h1><p style={{color:"var(--muted)"}}>Record cash and verified transfers, review submitted bank evidence and reconcile invoice balances.</p><PaymentRecorder invoices={invoices.rows}/><section className="glass" style={{padding:22,borderRadius:18,marginTop:18}}><h2 style={{marginTop:0}}>Payment records</h2>{!payments.rows.length?<p style={{color:"var(--muted)"}}>No payments recorded.</p>:<div style={{display:"grid",gap:12}}>{payments.rows.map(payment=><article key={payment.id} style={{padding:15,border:"1px solid var(--line)",borderRadius:12,display:"grid",gap:10}}><div style={{display:"flex",justifyContent:"space-between",gap:12,flexWrap:"wrap"}}><div><strong>₦{Number(payment.amount_ngn).toLocaleString("en-NG")}</strong><p style={{fontSize:12,color:"var(--muted)",margin:"5px 0"}}>{payment.provider.replaceAll("_"," ")} · {payment.id.slice(0,8).toUpperCase()}</p></div><span className="gold">{payment.status}</span></div>{payment.status==="pending"&&<PendingPayment id={payment.id} hasProof={Boolean(payment.proof_object_key)}/>}</article>)}</div>}</section><section className="glass" style={{padding:22,borderRadius:18,marginTop:18}}><h2 style={{marginTop:0}}>Official receipts</h2>{!receipts.rows.length?<p style={{color:"var(--muted)"}}>No receipts issued yet.</p>:receipts.rows.map(receipt=><p key={receipt.id} style={{fontSize:12,color:"var(--muted)"}}>{receipt.receipt_number} · ₦{Number(receipt.amount_ngn).toLocaleString("en-NG")} · {new Date(receipt.issued_at).toLocaleString("en-NG",{timeZone:"Africa/Lagos"})}</p>)}</section></div></main>;
}
