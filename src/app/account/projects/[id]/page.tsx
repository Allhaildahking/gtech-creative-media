import Link from "next/link";
import {notFound,redirect} from "next/navigation";
import {createClient} from "@/lib/supabase/server";
import PaymentProofForm from "../../payment-proof-form";
import ProjectActions from "../project-actions";
export const dynamic="force-dynamic";
export default async function ClientProjectPage({params}:{params:Promise<{id:string}>}){
 const {id}=await params;const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();if(!user)redirect("/login");
 const {data:project}=await supabase.from("projects").select("id,project_ref,title,status,client_notes,created_at").eq("id",id).eq("client_id",user.id).maybeSingle();if(!project)notFound();
 const [services,segments,invoices,deliveries,requests,complaints,reviews]=await Promise.all([
  supabase.from("project_services").select("service_name_snapshot,package_name_snapshot,quoted_price_ngn,quantity").eq("project_id",id),
  supabase.from("event_segments").select("label,starts_at,ends_at,location_text").eq("project_id",id).order("starts_at"),
  supabase.from("invoices").select("id,invoice_number,total_ngn,deposit_required_ngn,status,due_at").eq("project_id",id).order("created_at",{ascending:false}),
  supabase.from("project_deliveries").select("id,title,expires_at,download_enabled").eq("project_id",id).order("created_at",{ascending:false}),
  supabase.from("client_change_requests").select("id,request_type,status,reason,created_at,review_note").eq("project_id",id).order("created_at",{ascending:false}),
  supabase.from("project_complaints").select("id,subject,status,created_at,resolution_note").eq("project_id",id).order("created_at",{ascending:false}),
  supabase.from("client_reviews").select("id,rating,status").eq("project_id",id).maybeSingle()
 ]);
 return <main className="shell" style={{minHeight:"100vh",padding:"30px 0 80px"}}><div className="container"><Link href="/account" className="gold">← Client space</Link><section style={{paddingBlock:45}}><p className="gold" style={{fontSize:11,letterSpacing:".2em"}}>{project.project_ref}</p><h1 style={{fontSize:"clamp(34px,6vw,58px)",margin:"10px 0"}}>{project.title}</h1><p style={{color:"var(--muted)"}}>Project status: <span className="gold">{project.status.replaceAll("_"," ")}</span></p></section>
 <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,320px),1fr))",gap:14}}>
 <section className="glass" style={{padding:22,borderRadius:16}}><h2 style={{marginTop:0}}>Services</h2>{(services.data??[]).map((s,i)=><p key={i} style={{fontSize:13}}>{s.service_name_snapshot} · {s.package_name_snapshot} · ₦{Number(s.quoted_price_ngn).toLocaleString("en-NG")}</p>)}</section>
 <section className="glass" style={{padding:22,borderRadius:16}}><h2 style={{marginTop:0}}>Schedule</h2>{(segments.data??[]).map((s,i)=><div key={i} style={{paddingBlock:8,borderBottom:"1px solid var(--line)"}}><strong style={{fontSize:13}}>{s.label}</strong><p style={{fontSize:12,color:"var(--muted)",lineHeight:1.6}}>{new Date(s.starts_at).toLocaleString("en-NG",{timeZone:"Africa/Lagos"})} – {new Date(s.ends_at).toLocaleTimeString("en-NG",{timeZone:"Africa/Lagos"})}<br/>{s.location_text}</p></div>)}</section></div>
 <section className="glass" style={{padding:22,borderRadius:16,marginTop:14}}><h2 style={{marginTop:0}}>Invoices & payments</h2>{!invoices.data?.length?<p style={{color:"var(--muted)"}}>No invoice yet.</p>:(invoices.data??[]).map(i=><article key={i.id} style={{padding:14,border:"1px solid var(--line)",borderRadius:12,marginTop:10}}><div style={{display:"flex",justifyContent:"space-between",gap:12}}><strong>{i.invoice_number}</strong><span className="gold">{i.status}</span></div><p style={{color:"var(--muted)",fontSize:13}}>Total ₦{Number(i.total_ngn).toLocaleString("en-NG")} · Deposit ₦{Number(i.deposit_required_ngn).toLocaleString("en-NG")}</p>{!["paid","void","draft"].includes(i.status)&&<PaymentProofForm invoiceId={i.id}/>}</article>)}</section>
 <section className="glass" style={{padding:22,borderRadius:16,marginTop:14}}><h2 style={{marginTop:0}}>Final delivery</h2>{!deliveries.data?.length?<p style={{color:"var(--muted)"}}>Your finished media will appear here when GTECH releases it.</p>:(deliveries.data??[]).map(d=><div key={d.id} style={{display:"flex",justifyContent:"space-between",gap:12,flexWrap:"wrap",padding:"12px 0",borderBottom:"1px solid var(--line)"}}><div><strong>{d.title}</strong><p style={{color:"var(--muted)",fontSize:12}}>{d.expires_at?"Available until "+new Date(d.expires_at).toLocaleDateString("en-NG"):"No expiry set"}</p></div>{d.download_enabled?<a className="gold" href={"/api/deliveries/"+d.id+"/download"}>Download ↗</a>:<span style={{color:"var(--muted)",fontSize:12}}>Awaiting balance / release</span>}</div>)}</section>
 <section className="glass" style={{padding:22,borderRadius:16,marginTop:14}}><h2 style={{marginTop:0}}>Requests & support</h2>{(requests.data??[]).map(r=><p key={r.id} style={{fontSize:12,color:"var(--muted)"}}>{r.request_type} · {r.status} · {r.reason}</p>)}{(complaints.data??[]).map(c=><p key={c.id} style={{fontSize:12,color:"var(--muted)"}}>{c.subject} · {c.status}</p>)}{reviews.data&&<p style={{fontSize:12,color:"var(--muted)"}}>Your review: {reviews.data.rating}/5 · {reviews.data.status}</p>}<ProjectActions projectId={id} completed={project.status==="completed"&&!reviews.data}/></section>
 </div></main>;
}
