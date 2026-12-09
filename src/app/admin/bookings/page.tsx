import Link from "next/link";
import {redirect} from "next/navigation";
import {getAdminContext} from "@/lib/auth/management";
import BookingActions from "./booking-actions";
export const dynamic="force-dynamic";
export default async function BookingsPage(){
 const context=await getAdminContext();if(!context)redirect("/admin");
 const {data:bookings}=await context.supabase.from("booking_requests").select("id,project_id,invoice_id,status,deposit_required_ngn,created_at,rejection_reason").order("created_at",{ascending:false}).limit(100);
 const projectIds=[...new Set((bookings??[]).map(b=>b.project_id))];
 const bookingIds=(bookings??[]).map(b=>b.id);
 const [projects,segments,holds]=await Promise.all([
  projectIds.length?context.supabase.from("projects").select("id,title,project_ref,client_id").in("id",projectIds):Promise.resolve({data:[]}),
  projectIds.length?context.supabase.from("event_segments").select("project_id,label,starts_at,ends_at,location_text").in("project_id",projectIds).order("starts_at"):Promise.resolve({data:[]}),
  bookingIds.length?context.supabase.from("booking_holds").select("booking_request_id,expires_at,released_at").in("booking_request_id",bookingIds):Promise.resolve({data:[]})
 ]);
 const projectMap=new Map((projects.data??[]).map(p=>[p.id,p]));
 return <main className="shell" style={{minHeight:"100vh",padding:"30px 0 80px"}}><div className="container"><Link href="/admin" className="gold">← Management</Link><h1 style={{fontSize:44,margin:"26px 0 8px"}}>Booking desk</h1><p style={{color:"var(--muted)"}}>Check deposit verification and resource holds before confirming any booking.</p><div style={{display:"grid",gap:14,marginTop:28}}>{!bookings?.length?<section className="glass" style={{padding:24,borderRadius:16}}>No booking requests yet.</section>:bookings.map(b=>{const project=projectMap.get(b.project_id);const hold=(holds.data??[]).find(h=>h.booking_request_id===b.id);return <article key={b.id} className="glass" style={{padding:22,borderRadius:16}}><div style={{display:"flex",justifyContent:"space-between",gap:16,flexWrap:"wrap"}}><div><span className="gold" style={{fontSize:11}}>{project?.project_ref||b.id.slice(0,8)}</span><h2 style={{fontSize:20,margin:"6px 0"}}><Link className="gold" href={"/admin/projects/"+b.project_id}>{project?.title||"Project"} ↗</Link></h2><p style={{color:"var(--muted)",fontSize:12,margin:0}}>Booking {b.id.slice(0,8).toUpperCase()} · Deposit ₦{Number(b.deposit_required_ngn).toLocaleString("en-NG")}</p></div><span className="gold" style={{fontSize:12}}>{b.status.replaceAll("_"," ")}</span></div><div style={{marginBlock:15,display:"grid",gap:8}}>{(segments.data??[]).filter(s=>s.project_id===b.project_id).map((s,i)=><p key={i} style={{fontSize:13,color:"var(--muted)",margin:0}}>{s.label} · {new Date(s.starts_at).toLocaleString("en-NG",{timeZone:"Africa/Lagos"})} – {new Date(s.ends_at).toLocaleTimeString("en-NG",{timeZone:"Africa/Lagos"})} · {s.location_text}</p>)}</div>{hold&&<p style={{fontSize:12,color:"var(--muted)"}}>Hold expiry: {new Date(hold.expires_at).toLocaleString("en-NG",{timeZone:"Africa/Lagos"})}{hold.released_at?" · released":""}</p>}{b.rejection_reason&&<p style={{color:"var(--muted)",fontSize:12}}>Reason: {b.rejection_reason}</p>}<BookingActions id={b.id} status={b.status}/></article>})}</div></div></main>;
}
