import Link from "next/link";
import {redirect} from "next/navigation";
import {getAdminContext} from "@/lib/auth/management";
import ChangeRequestEditor from "./change-request-editor";
import ComplaintEditor from "./complaint-editor";
import ReviewEditor from "./review-editor";
export const dynamic="force-dynamic";
export default async function SupportPage(){
 const context=await getAdminContext();if(!context)redirect("/admin");
 const [requests,complaints,reviews]=await Promise.all([
  context.supabase.from("client_change_requests").select("id,project_id,request_type,requested_starts_at,requested_ends_at,reason,status,review_note,created_at").eq("status","pending").order("created_at",{ascending:true}),
  context.supabase.from("project_complaints").select("id,project_id,subject,description,status,resolution_note,created_at").not("status","in",'("resolved","closed")').order("created_at",{ascending:true}),
  context.supabase.from("client_reviews").select("id,project_id,rating,review_text,status,public_response,created_at").eq("status","pending").order("created_at",{ascending:true})
 ]);
 const ids=[...new Set([...(requests.data??[]).map(x=>x.project_id),...(complaints.data??[]).map(x=>x.project_id),...(reviews.data??[]).map(x=>x.project_id)])];
 const {data:projects}=ids.length?await context.supabase.from("projects").select("id,project_ref,title").in("id",ids):{data:[]};
 const map=new Map((projects??[]).map(p=>[p.id,p]));
 return <main className="shell" style={{minHeight:"100vh",padding:"30px 0 80px"}}><div className="container"><Link href="/admin" className="gold">← Management</Link><h1 style={{fontSize:44,margin:"26px 0 8px"}}>Client support & reviews</h1><p style={{color:"var(--muted)"}}>Review schedule changes, resolve complaints and moderate verified client reviews.</p>
 <section style={{marginTop:28}}><h2>Change requests</h2>{!requests.data?.length?<p style={{color:"var(--muted)"}}>No pending requests.</p>:requests.data.map(r=><article key={r.id} className="glass" style={{padding:18,borderRadius:14,marginTop:10}}><strong>{map.get(r.project_id)?.project_ref} · {r.request_type}</strong><p style={{fontSize:13,color:"var(--muted)"}}>{r.reason}</p>{r.requested_starts_at&&<p style={{fontSize:12,color:"var(--muted)"}}>Requested: {new Date(r.requested_starts_at).toLocaleString("en-NG",{timeZone:"Africa/Lagos"})} – {r.requested_ends_at?new Date(r.requested_ends_at).toLocaleString("en-NG",{timeZone:"Africa/Lagos"}):""}</p>}<ChangeRequestEditor id={r.id} type={r.request_type}/></article>)}</section>
 <section style={{marginTop:32}}><h2>Complaints</h2>{!complaints.data?.length?<p style={{color:"var(--muted)"}}>No open complaints.</p>:complaints.data.map(c=><article key={c.id} className="glass" style={{padding:18,borderRadius:14,marginTop:10}}><strong>{map.get(c.project_id)?.project_ref} · {c.subject}</strong><p style={{fontSize:13,color:"var(--muted)",lineHeight:1.6}}>{c.description}</p><ComplaintEditor id={c.id} status={c.status} note={c.resolution_note??""}/></article>)}</section>
 <section style={{marginTop:32}}><h2>Reviews awaiting moderation</h2>{!reviews.data?.length?<p style={{color:"var(--muted)"}}>No reviews awaiting approval.</p>:reviews.data.map(r=><article key={r.id} className="glass" style={{padding:18,borderRadius:14,marginTop:10}}><strong>{map.get(r.project_id)?.project_ref} · {r.rating}/5</strong><p style={{fontSize:13,color:"var(--muted)"}}>{r.review_text||"No written comment."}</p><ReviewEditor id={r.id} response={r.public_response??""}/></article>)}</section>
 </div></main>;
}
