import Link from "next/link";
import {redirect} from "next/navigation";
import {getNeonAdminContext} from "@/lib/auth/neon-context";
import {query} from "@/lib/db/pool";
import ChangeRequestEditor from "./change-request-editor";
import ComplaintEditor from "./complaint-editor";
import ReviewEditor from "./review-editor";
export const dynamic="force-dynamic";
export default async function SupportPage(){
 const context=await getNeonAdminContext();if(!context)redirect("/admin");
 const [requests,complaints,reviews]=await Promise.all([
  query<{id:string;project_id:string;request_type:string;requested_starts_at:Date|null;requested_ends_at:Date|null;reason:string;status:string;review_note:string|null;created_at:Date}>("select id,project_id,request_type,requested_starts_at,requested_ends_at,reason,status,review_note,created_at from public.client_change_requests where status='pending' order by created_at asc"),
  query<{id:string;project_id:string;subject:string;description:string;status:string;resolution_note:string|null;created_at:Date}>("select id,project_id,subject,description,status,resolution_note,created_at from public.project_complaints where status not in ('resolved','closed') order by created_at asc"),
  query<{id:string;project_id:string;rating:number;review_text:string;status:string;public_response:string|null;created_at:Date}>("select id,project_id,rating,review_text,status,public_response,created_at from public.client_reviews where status='pending' order by created_at asc")
 ]);
 const ids=[...new Set([...requests.rows.map(x=>x.project_id),...complaints.rows.map(x=>x.project_id),...reviews.rows.map(x=>x.project_id)])];
 const projects=ids.length?await query<{id:string;project_ref:string;title:string}>("select id,project_ref,title from public.projects where id=any($1::uuid[])",[ids]):{rows:[]};
 const map=new Map(projects.rows.map(p=>[p.id,p]));
 return <main className="shell" style={{minHeight:"100vh",padding:"30px 0 80px"}}><div className="container"><Link href="/admin" className="gold">← Management</Link><h1 style={{fontSize:44,margin:"26px 0 8px"}}>Client support & reviews</h1><p style={{color:"var(--muted)"}}>Review schedule changes, resolve complaints and moderate verified client reviews.</p>
 <section style={{marginTop:28}}><h2>Change requests</h2>{!requests.rows.length?<p style={{color:"var(--muted)"}}>No pending requests.</p>:requests.rows.map(r=><article key={r.id} className="glass" style={{padding:18,borderRadius:14,marginTop:10}}><strong>{map.get(r.project_id)?.project_ref} · {r.request_type}</strong><p style={{fontSize:13,color:"var(--muted)"}}>{r.reason}</p>{r.requested_starts_at&&<p style={{fontSize:12,color:"var(--muted)"}}>Requested: {new Date(r.requested_starts_at).toLocaleString("en-NG",{timeZone:"Africa/Lagos"})} – {r.requested_ends_at?new Date(r.requested_ends_at).toLocaleString("en-NG",{timeZone:"Africa/Lagos"}):""}</p>}<ChangeRequestEditor id={r.id} type={r.request_type}/></article>)}</section>
 <section style={{marginTop:32}}><h2>Complaints</h2>{!complaints.rows.length?<p style={{color:"var(--muted)"}}>No open complaints.</p>:complaints.rows.map(c=><article key={c.id} className="glass" style={{padding:18,borderRadius:14,marginTop:10}}><strong>{map.get(c.project_id)?.project_ref} · {c.subject}</strong><p style={{fontSize:13,color:"var(--muted)",lineHeight:1.6}}>{c.description}</p><ComplaintEditor id={c.id} status={c.status} note={c.resolution_note??""}/></article>)}</section>
 <section style={{marginTop:32}}><h2>Reviews awaiting moderation</h2>{!reviews.rows.length?<p style={{color:"var(--muted)"}}>No reviews awaiting approval.</p>:reviews.rows.map(r=><article key={r.id} className="glass" style={{padding:18,borderRadius:14,marginTop:10}}><strong>{map.get(r.project_id)?.project_ref} · {r.rating}/5</strong><p style={{fontSize:13,color:"var(--muted)"}}>{r.review_text||"No written comment."}</p><ReviewEditor id={r.id} response={r.public_response??""}/></article>)}</section>
 </div></main>;
}
