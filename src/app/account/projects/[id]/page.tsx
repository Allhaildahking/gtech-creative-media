import Link from "next/link";
import {notFound,redirect} from "next/navigation";
import {getNeonAppContext} from "@/lib/auth/neon-context";
import {query} from "@/lib/db/pool";
import PaymentProofForm from "../../payment-proof-form";
import ProjectActions from "../project-actions";
import QuoteAcceptButton from "../quote-accept-button";
import ConsentForm from "../consent-form";
import ClientProjectGallery from "../gallery";

export const dynamic="force-dynamic";

export default async function ClientProjectPage({params}:{params:Promise<{id:string}>}){
 const {id}=await params;
 const context=await getNeonAppContext();
 if(!context)redirect("/login");
 const projectResult=await query<{id:string;project_ref:string;title:string;status:string;client_notes:string|null;created_at:Date}>(
  "select id,project_ref,title,status,client_notes,created_at from public.projects where id=$1 and client_id=$2 limit 1",[id,context.user.id]);
 const project=projectResult.rows[0];if(!project)notFound();

 const [services,segments,invoices,quotes,deliveries,requests,complaints,reviews,receipts,consents]=await Promise.all([
  query<{service_name_snapshot:string;package_name_snapshot:string;quoted_price_ngn:string;quantity:number}>("select service_name_snapshot,package_name_snapshot,quoted_price_ngn,quantity from public.project_services where project_id=$1",[id]),
  query<{label:string;starts_at:Date;ends_at:Date;location_text:string;duration_pending:boolean}>("select label,starts_at,ends_at,location_text,duration_pending from public.event_segments where project_id=$1 order by starts_at",[id]),
  query<{id:string;invoice_number:string;total_ngn:string;deposit_required_ngn:string;status:string;due_at:Date|null}>("select id,invoice_number,total_ngn,deposit_required_ngn,status,due_at from public.invoices where project_id=$1 order by created_at desc",[id]),
  query<{id:string;quote_number:string;status:string;total_ngn:string;deposit_percent:string;expires_at:Date|null;terms_snapshot:string;lines_snapshot:unknown}>("select id,quote_number,status,total_ngn,deposit_percent,expires_at,terms_snapshot,lines_snapshot from public.project_quotes where project_id=$1 order by created_at desc",[id]),
  query<{id:string;title:string;expires_at:Date|null;download_enabled:boolean}>("select id,title,expires_at,download_enabled from public.project_deliveries where project_id=$1 order by created_at desc",[id]),
  query<{id:string;request_type:string;status:string;reason:string;created_at:Date;review_note:string|null}>("select id,request_type,status,reason,created_at,review_note from public.client_change_requests where project_id=$1 order by created_at desc",[id]),
  query<{id:string;subject:string;status:string;created_at:Date;resolution_note:string|null}>("select id,subject,status,created_at,resolution_note from public.project_complaints where project_id=$1 order by created_at desc",[id]),
  query<{id:string;rating:number;status:string}>("select id,rating,status from public.client_reviews where project_id=$1 limit 1",[id]),
  query<{id:string;receipt_number:string;amount_ngn:string;issued_at:Date}>("select id,receipt_number,amount_ngn,issued_at from public.payment_receipts where project_id=$1 order by issued_at desc",[id]),
  query<{id:string;purpose:string;granted:boolean;granted_at:Date|null;withdrawn_at:Date|null;subject_is_minor:boolean}>("select id,purpose,granted,granted_at,withdrawn_at,subject_is_minor from public.media_consents where project_id=$1 order by created_at desc",[id]),
 ]);
 const review=reviews.rows[0]??null;

 return <main className="shell" style={{minHeight:"100vh",padding:"30px 0 80px"}}><div className="container">
  <Link href="/account" className="gold">← Client space</Link>
  <section style={{paddingBlock:45}}><p className="gold" style={{fontSize:11,letterSpacing:".2em"}}>{project.project_ref}</p><h1 style={{fontSize:"clamp(34px,6vw,58px)",margin:"10px 0"}}>{project.title}</h1><p style={{color:"var(--muted)"}}>Project status: <span className="gold">{project.status.replaceAll("_"," ")}</span></p></section>
  <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,320px),1fr))",gap:14}}>
   <section className="glass" style={{padding:22,borderRadius:16}}><h2 style={{marginTop:0}}>Services</h2>{services.rows.map((s,i)=><p key={i} style={{fontSize:13}}>{s.service_name_snapshot} · {s.package_name_snapshot} · Qty {s.quantity} · ₦{Number(s.quoted_price_ngn).toLocaleString("en-NG")}</p>)}</section>
   <section className="glass" style={{padding:22,borderRadius:16}}><h2 style={{marginTop:0}}>Schedule</h2>{segments.rows.map((s,i)=><div key={i} style={{paddingBlock:8,borderBottom:"1px solid var(--line)"}}><strong style={{fontSize:13}}>{s.label}</strong><p style={{fontSize:12,color:"var(--muted)",lineHeight:1.6}}>{new Date(s.starts_at).toLocaleString("en-NG",{timeZone:"Africa/Lagos"})} – {new Date(s.ends_at).toLocaleTimeString("en-NG",{timeZone:"Africa/Lagos"})}<br/>{s.location_text}{s.duration_pending?" · Awaiting GTECH duration confirmation":""}</p></div>)}</section>
  </div>
  <section className="glass" style={{padding:22,borderRadius:16,marginTop:14}}><h2 style={{marginTop:0}}>Quotes</h2>{!quotes.rows.length?<p style={{color:"var(--muted)"}}>GTECH is preparing your final quote.</p>:quotes.rows.map(q=><article key={q.id} style={{padding:14,border:"1px solid var(--line)",borderRadius:12,marginTop:10}}><div style={{display:"flex",justifyContent:"space-between",gap:12}}><strong>{q.quote_number}</strong><span className="gold">{q.status}</span></div><p style={{fontSize:18,margin:"8px 0"}}>₦{Number(q.total_ngn).toLocaleString("en-NG")}</p><p style={{fontSize:12,color:"var(--muted)"}}>{q.deposit_percent}% deposit · Expires {q.expires_at?new Date(q.expires_at).toLocaleDateString("en-NG"):"not set"}</p>{Array.isArray(q.lines_snapshot)&&q.lines_snapshot.map((line,index)=>{const item=line as {description?:string;quantity?:number;unitPriceNgn?:number};return <p key={index} style={{fontSize:12,color:"var(--muted)"}}>{item.description||"Service"} · Qty {item.quantity||1} · ₦{Number(item.unitPriceNgn||0).toLocaleString("en-NG")}</p>})}<p style={{fontSize:12,color:"var(--muted)",whiteSpace:"pre-wrap"}}>{q.terms_snapshot}</p>{q.status==="sent"&&<QuoteAcceptButton id={q.id}/>}</article>)}</section>
  <section className="glass" style={{padding:22,borderRadius:16,marginTop:14}}><h2 style={{marginTop:0}}>Invoices & payments</h2>{!invoices.rows.length?<p style={{color:"var(--muted)"}}>No invoice yet.</p>:invoices.rows.map(i=><article key={i.id} style={{padding:14,border:"1px solid var(--line)",borderRadius:12,marginTop:10}}><div style={{display:"flex",justifyContent:"space-between",gap:12}}><strong>{i.invoice_number}</strong><span className="gold">{i.status}</span></div><p style={{color:"var(--muted)",fontSize:13}}>Total ₦{Number(i.total_ngn).toLocaleString("en-NG")} · Deposit ₦{Number(i.deposit_required_ngn).toLocaleString("en-NG")}</p><p style={{fontSize:12}}><a className="gold" href={"/api/invoices/"+i.id} target="_blank" rel="noreferrer">View / print invoice ↗</a></p>{!["paid","void","draft"].includes(i.status)&&<PaymentProofForm invoiceId={i.id}/>}</article>)}{receipts.rows.length>0&&<div style={{marginTop:18}}><h3>Payment receipts</h3>{receipts.rows.map(r=><p key={r.id} style={{fontSize:12,color:"var(--muted)"}}>{r.receipt_number} · ₦{Number(r.amount_ngn).toLocaleString("en-NG")} · <a className="gold" href={"/api/receipts/"+r.id} target="_blank" rel="noreferrer">View / print receipt ↗</a></p>)}</div>}</section>
  <section className="glass" style={{padding:22,borderRadius:16,marginTop:14}}><h2 style={{marginTop:0}}>Private gallery & final delivery</h2><ClientProjectGallery projectId={id} fallbackDeliveries={deliveries.rows}/></section>
  <section className="glass" style={{padding:22,borderRadius:16,marginTop:14}}><h2 style={{marginTop:0}}>Media permissions</h2><p style={{fontSize:12,color:"var(--muted)"}}>Your creative work is not used for promotion without separate permission.</p>{consents.rows.map(c=><p key={c.id} style={{fontSize:12,color:"var(--muted)"}}>{c.purpose.replaceAll("_"," ")} · {c.granted&&!c.withdrawn_at?"Granted":"Not granted / withdrawn"}{c.subject_is_minor?" · Guardian confirmation recorded":""}</p>)}<ConsentForm projectId={id}/></section>
  <section className="glass" style={{padding:22,borderRadius:16,marginTop:14}}><h2 style={{marginTop:0}}>Requests & support</h2>{requests.rows.map(r=><p key={r.id} style={{fontSize:12,color:"var(--muted)"}}>{r.request_type} · {r.status} · {r.reason}</p>)}{complaints.rows.map(c=><p key={c.id} style={{fontSize:12,color:"var(--muted)"}}>{c.subject} · {c.status}</p>)}{review&&<p style={{fontSize:12,color:"var(--muted)"}}>Your review: {review.rating}/5 · {review.status}</p>}<ProjectActions projectId={id} completed={project.status==="completed"&&!review}/></section>
 </div></main>;
}
