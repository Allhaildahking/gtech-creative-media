import Link from "next/link";
import {redirect} from "next/navigation";
import {getNeonAdminContext} from "@/lib/auth/neon-context";
import {query} from "@/lib/db/pool";
import BookingActions from "./booking-actions";
export const dynamic="force-dynamic";
export default async function BookingsPage(){
 const context=await getNeonAdminContext();if(!context)redirect("/admin");
 const [bookingsResult,waitlistResult]=await Promise.all([
  query<{id:string;project_id:string;invoice_id:string|null;status:string;deposit_required_ngn:string;created_at:Date;rejection_reason:string|null}>("select id,project_id,invoice_id,status,deposit_required_ngn,created_at,rejection_reason from public.booking_requests order by created_at desc limit 100"),
  query<{id:string;project_id:string;booking_request_id:string;status:string;created_at:Date;notified_at:Date|null}>("select id,project_id,booking_request_id,status,created_at,notified_at from public.booking_waitlist where status=any($1::text[]) order by created_at asc limit 100",[["pending","notified"]]),
 ]);
 const bookings=bookingsResult.rows,waitlist=waitlistResult.rows;
 const projectIds=[...new Set([...bookings.map(b=>b.project_id),...waitlist.map(w=>w.project_id)])];
 const bookingIds=bookings.map(b=>b.id);
 const [projects,segments,holds]=await Promise.all([
  projectIds.length?query<{id:string;title:string;project_ref:string;client_id:string|null}>("select id,title,project_ref,client_id from public.projects where id=any($1::uuid[])",[projectIds]):Promise.resolve({rows:[]}),
  projectIds.length?query<{project_id:string;label:string;starts_at:Date;ends_at:Date;location_text:string}>("select project_id,label,starts_at,ends_at,location_text from public.event_segments where project_id=any($1::uuid[]) order by starts_at",[projectIds]):Promise.resolve({rows:[]}),
  bookingIds.length?query<{booking_request_id:string;expires_at:Date;released_at:Date|null}>("select booking_request_id,expires_at,released_at from public.booking_holds where booking_request_id=any($1::uuid[])",[bookingIds]):Promise.resolve({rows:[]})
 ]);
 const projectMap=new Map(projects.rows.map(p=>[p.id,p]));
 return <main className="shell" style={{minHeight:"100vh",padding:"30px 0 80px"}}><div className="container"><Link href="/admin" className="gold">← Management</Link><h1 style={{fontSize:44,margin:"26px 0 8px"}}>Booking desk</h1><p style={{color:"var(--muted)"}}>Check deposit verification and resource holds before confirming any booking.</p>
 <section className="glass" style={{padding:22,borderRadius:16,marginTop:24}}><h2 style={{marginTop:0}}>Availability waitlist</h2>{!waitlist.length?<p style={{color:"var(--muted)"}}>No clients are waiting for an unavailable time window.</p>:<div style={{display:"grid",gap:10}}>{waitlist.map(item=>{const project=projectMap.get(item.project_id);return <div key={item.id} style={{display:"flex",justifyContent:"space-between",gap:12,flexWrap:"wrap",padding:12,border:"1px solid var(--line)",borderRadius:12}}><div><strong><Link className="gold" href={"/admin/projects/"+item.project_id}>{project?.project_ref||item.project_id.slice(0,8)} · {project?.title||"Project"} ↗</Link></strong><p style={{fontSize:12,color:"var(--muted)",margin:"5px 0 0"}}>{item.notified_at?"Availability notice sent":"Waiting for a resource opening"} · {new Date(item.created_at).toLocaleDateString("en-NG",{timeZone:"Africa/Lagos"})}</p></div><span className="gold" style={{fontSize:12}}>{item.status}</span></div>})}</div>}</section>
 <div style={{display:"grid",gap:14,marginTop:28}}>{!bookings.length?<section className="glass" style={{padding:24,borderRadius:16}}>No booking requests yet.</section>:bookings.map(b=>{const project=projectMap.get(b.project_id);const hold=holds.rows.find(h=>h.booking_request_id===b.id);return <article key={b.id} className="glass" style={{padding:22,borderRadius:16}}><div style={{display:"flex",justifyContent:"space-between",gap:16,flexWrap:"wrap"}}><div><span className="gold" style={{fontSize:11}}>{project?.project_ref||b.id.slice(0,8)}</span><h2 style={{fontSize:20,margin:"6px 0"}}><Link className="gold" href={"/admin/projects/"+b.project_id}>{project?.title||"Project"} ↗</Link></h2><p style={{color:"var(--muted)",fontSize:12,margin:0}}>Booking {b.id.slice(0,8).toUpperCase()} · Deposit ₦{Number(b.deposit_required_ngn).toLocaleString("en-NG")}</p></div><span className="gold" style={{fontSize:12}}>{b.status.replaceAll("_"," ")}</span></div><div style={{marginBlock:15,display:"grid",gap:8}}>{segments.rows.filter(s=>s.project_id===b.project_id).map((s,i)=><p key={i} style={{fontSize:13,color:"var(--muted)",margin:0}}>{s.label} · {new Date(s.starts_at).toLocaleString("en-NG",{timeZone:"Africa/Lagos"})} – {new Date(s.ends_at).toLocaleTimeString("en-NG",{timeZone:"Africa/Lagos"})} · {s.location_text}</p>)}</div>{hold&&<p style={{fontSize:12,color:"var(--muted)"}}>Hold expiry: {new Date(hold.expires_at).toLocaleString("en-NG",{timeZone:"Africa/Lagos"})}{hold.released_at?" · released":""}</p>}{b.rejection_reason&&<p style={{color:"var(--muted)",fontSize:12}}>Reason: {b.rejection_reason}</p>}<BookingActions id={b.id} status={b.status}/></article>})}</div>
 </div></main>;
}
