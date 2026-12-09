import Link from "next/link";
import {notFound,redirect} from "next/navigation";
import {getAdminContext} from "@/lib/auth/management";
import ProjectStatusForm from "../project-status-form";
import TaskCreateForm from "../task-create-form";
import TaskEditor from "../task-editor";
import DeliveryUploadForm from "../delivery-upload-form";
import DeliveryAccess from "../delivery-access";
import QuoteForm from "../quote-form";
import EventSegmentEditor from "../event-segment-editor";
export const dynamic="force-dynamic";
export default async function AdminProjectPage({params}:{params:Promise<{id:string}>}){
 const {id}=await params;const context=await getAdminContext();if(!context)redirect("/admin");
 const {data:project}=await context.supabase.from("projects").select("id,project_ref,title,status,client_id,client_email,client_phone,client_notes,internal_notes,subject_is_minor,guardian_name,guardian_relationship,guardian_confirmed,created_at").eq("id",id).maybeSingle();if(!project)notFound();
 const [services,segments,invoices,quotes,tasks,staff,deliveries,requests,complaints,payments,consents]=await Promise.all([
  context.supabase.from("project_services").select("service_name_snapshot,package_name_snapshot,quoted_price_ngn,quantity").eq("project_id",id),
  context.supabase.from("event_segments").select("id,label,starts_at,ends_at,location_text,client_notes,duration_pending").eq("project_id",id).order("starts_at"),
  context.supabase.from("invoices").select("id,invoice_number,total_ngn,deposit_required_ngn,status").eq("project_id",id).order("created_at",{ascending:false}),
  context.supabase.from("project_quotes").select("id,quote_number,status,total_ngn,deposit_percent,expires_at").eq("project_id",id).order("created_at",{ascending:false}),
  context.supabase.from("project_tasks").select("id,title,description,status,assigned_to,due_at").eq("project_id",id).order("created_at"),
  context.supabase.from("staff_profiles").select("user_id,title,profiles(full_name)").eq("is_active",true),
  context.supabase.from("project_deliveries").select("id,title,expires_at,download_enabled,storage_prefix").eq("project_id",id).order("created_at",{ascending:false}),
  context.supabase.from("client_change_requests").select("id,request_type,status,reason,created_at").eq("project_id",id).order("created_at",{ascending:false}),
  context.supabase.from("project_complaints").select("id,subject,status,description,created_at").eq("project_id",id).order("created_at",{ascending:false}),
  context.supabase.from("payment_transactions").select("id,amount_ngn,provider,status,created_at").eq("project_id",id).order("created_at",{ascending:false}),
  context.supabase.from("media_consents").select("id,purpose,granted,subject_is_minor,guardian_name,guardian_relationship,guardian_confirmed,created_at").eq("project_id",id).order("created_at",{ascending:false})
 ]);
 return <main className="shell" style={{minHeight:"100vh",padding:"30px 0 80px"}}><div className="container"><Link href="/admin/projects" className="gold">← Projects</Link><section style={{paddingBlock:38}}><p className="gold" style={{fontSize:11,letterSpacing:".2em"}}>{project.project_ref}</p><h1 style={{fontSize:"clamp(34px,6vw,58px)",margin:"10px 0"}}>{project.title}</h1><p style={{color:"var(--muted)",fontSize:13}}>{project.client_email} · {project.client_phone}</p><ProjectStatusForm id={id} status={project.status}/>{project.subject_is_minor&&<p style={{color:"var(--gold)",fontSize:12,marginTop:12}}>Minor involved · Guardian: {project.guardian_name} ({project.guardian_relationship}) · Confirmed: {project.guardian_confirmed?"Yes":"No"}</p>}</section>
 <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,330px),1fr))",gap:14}}>
 <section className="glass" style={{padding:20,borderRadius:16}}><h2 style={{marginTop:0}}>Services & quote lines</h2>{(services.data??[]).map((s,i)=><p key={i} style={{fontSize:13}}>{s.service_name_snapshot} · {s.package_name_snapshot} · ₦{Number(s.quoted_price_ngn).toLocaleString("en-NG")}</p>)}</section>
 <section className="glass" style={{padding:20,borderRadius:16}}><h2 style={{marginTop:0}}>Event schedule</h2>{(segments.data??[]).map((s,i)=><div key={i} style={{paddingBlock:8,borderBottom:"1px solid var(--line)"}}><strong style={{fontSize:13}}>{s.label}</strong><p style={{fontSize:12,color:"var(--muted)",lineHeight:1.6}}>{new Date(s.starts_at).toLocaleString("en-NG",{timeZone:"Africa/Lagos"})} – {new Date(s.ends_at).toLocaleTimeString("en-NG",{timeZone:"Africa/Lagos"})}<br/>{s.location_text} · {s.duration_pending?"Duration unconfirmed":"Duration confirmed"}</p><EventSegmentEditor id={s.id} label={s.label} startsAt={new Date(s.starts_at).toLocaleString("sv-SE",{timeZone:"Africa/Lagos"}).replace(" ","T").slice(0,16)} endsAt={new Date(s.ends_at).toLocaleString("sv-SE",{timeZone:"Africa/Lagos"}).replace(" ","T").slice(0,16)} location={s.location_text}/></div>)}</section>
 <section className="glass" style={{padding:20,borderRadius:16}}><h2 style={{marginTop:0}}>Quotes & invoices</h2>{(quotes.data??[]).map(q=><p key={q.id} style={{fontSize:12}}>{q.quote_number} · ₦{Number(q.total_ngn).toLocaleString("en-NG")} · {q.deposit_percent}% deposit · {q.status}</p>)}</section>
 <section className="glass" style={{padding:20,borderRadius:16}}><h2 style={{marginTop:0}}>Invoices & payment activity</h2>{(invoices.data??[]).map(i=><p key={i.id} style={{fontSize:12}}>{i.invoice_number} · ₦{Number(i.total_ngn).toLocaleString("en-NG")} · deposit ₦{Number(i.deposit_required_ngn).toLocaleString("en-NG")} · {i.status}</p>)}{(payments.data??[]).map(p=><p key={p.id} style={{fontSize:12,color:"var(--muted)"}}>₦{Number(p.amount_ngn).toLocaleString("en-NG")} · {p.provider} · {p.status}</p>)}</section>
 <section className="glass" style={{padding:20,borderRadius:16}}><h2 style={{marginTop:0}}>Media consent record</h2>{(consents.data??[]).map(c=><p key={c.id} style={{fontSize:12,color:"var(--muted)"}}>{c.purpose} · {c.granted?"Granted":"Withdrawn / denied"}{c.subject_is_minor?" · Minor":""}{c.guardian_confirmed?" · Guardian confirmed":""}</p>)}</section>
 <section className="glass" style={{padding:20,borderRadius:16}}><h2 style={{marginTop:0}}>Client change requests</h2>{(requests.data??[]).map(r=><p key={r.id} style={{fontSize:12,color:"var(--muted)"}}>{r.request_type} · {r.status} · {r.reason}</p>)}{!(requests.data??[]).length&&<p style={{color:"var(--muted)",fontSize:12}}>No requests.</p>}<h2>Complaints</h2>{(complaints.data??[]).map(c=><p key={c.id} style={{fontSize:12,color:"var(--muted)"}}>{c.subject} · {c.status}</p>)}</section>
 </div>
 <section className="glass" style={{padding:22,borderRadius:16,marginTop:16}}><QuoteForm projectId={id}/></section>
 <section className="glass" style={{padding:22,borderRadius:16,marginTop:16}}><h2 style={{marginTop:0}}>Production tasks</h2><TaskCreateForm projectId={id} staff={(staff.data??[]).map((member) => ({...member, profiles: Array.isArray(member.profiles) ? member.profiles[0] ?? null : member.profiles}))}/><div style={{display:"grid",gap:10,marginTop:16}}>{(tasks.data??[]).map(t=><article key={t.id} style={{padding:15,border:"1px solid var(--line)",borderRadius:12}}><strong>{t.title}</strong><p style={{fontSize:12,color:"var(--muted)"}}>{t.description||"No extra instructions"} · {t.due_at?new Date(t.due_at).toLocaleString("en-NG",{timeZone:"Africa/Lagos"}):"No deadline"}</p><TaskEditor id={t.id} status={t.status} assignee={t.assigned_to}/></article>)}</div></section>
 <section className="glass" style={{padding:22,borderRadius:16,marginTop:16}}><h2 style={{marginTop:0}}>Final media delivery</h2><DeliveryUploadForm projectId={id}/><div style={{display:"grid",gap:10,marginTop:16}}>{(deliveries.data??[]).map(d=><article key={d.id} style={{padding:14,border:"1px solid var(--line)",borderRadius:12}}><strong>{d.title}</strong><p style={{fontSize:12,color:"var(--muted)"}}>Expires {d.expires_at?new Date(d.expires_at).toLocaleDateString("en-NG"):"not set"} · {d.download_enabled?"Downloads released":"Locked"}</p><DeliveryAccess id={d.id} enabled={d.download_enabled}/></article>)}</div></section>
 </div></main>;
}
