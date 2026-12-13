import Link from "next/link";
import {redirect} from "next/navigation";
import {getNeonManagementContext} from "@/lib/auth/neon-context";
import {query} from "@/lib/db/pool";
export const dynamic="force-dynamic";
export default async function AdminDashboard(){
 const context=await getNeonManagementContext();if(!context)redirect("/login");
 if(context.profile.role==="finance")redirect("/admin/finance");
 const [enquiries,bookings,projects,invoices]=await Promise.all([
  query<{id:string;status:string;created_at:Date;full_name:string;service_interest:string}>("select id,status,created_at,full_name,service_interest from public.enquiries order by created_at desc limit 6"),
  query<{id:string;status:string;created_at:Date}>("select id,status,created_at from public.booking_requests order by created_at desc limit 6"),
  query<{count:string}>("select count(*)::text as count from public.projects"),
  query<{count:string}>("select count(*)::text as count from public.invoices")
 ]);
 const stats=[
  {label:"Projects",value:Number(projects.rows[0]?.count??0),href:"/admin/projects"},
  {label:"Invoices",value:Number(invoices.rows[0]?.count??0),href:"/admin/finance"},
  {label:"New enquiries",value:enquiries.rows.filter(x=>x.status==="new").length,href:"/admin/enquiries"},
  {label:"Pending bookings",value:bookings.rows.filter(x=>["slot_held","deposit_pending","deposit_verified_pending_approval","pending_request"].includes(x.status)).length,href:"/admin/bookings"}
 ];
 return <main className="shell" style={{minHeight:"100vh",padding:"30px 0 80px"}}><div className="container">
  <header style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:18}}><Link href="/" className="gold" style={{letterSpacing:".16em",fontSize:12}}>GTECH · MANAGEMENT</Link><span style={{color:"var(--muted)",fontSize:12}}>{context.profile.full_name||context.user.email} · {context.profile.role}</span></header>
  <section style={{paddingBlock:60}}><p className="gold" style={{fontSize:11,letterSpacing:".2em"}}>OPERATIONS OVERVIEW</p><h1 style={{fontSize:"clamp(38px,6vw,66px)",margin:"10px 0"}}>Management desk.</h1><p style={{color:"var(--muted)"}}>Bookings, client work and business operations in one place.</p></section>
  <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(190px,1fr))",gap:12}}>{stats.map(s=><Link key={s.label} href={s.href} className="glass" style={{padding:22,borderRadius:16}}><p style={{color:"var(--muted)",fontSize:12,margin:0}}>{s.label}</p><strong style={{fontSize:36,display:"block",marginTop:10}}>{s.value}</strong><span className="gold" style={{fontSize:12}}>Open →</span></Link>)}</div>
  <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,340px),1fr))",gap:16,marginTop:24}}>
   <section className="glass" style={{padding:22,borderRadius:18}}><div style={{display:"flex",justifyContent:"space-between"}}><h2 style={{margin:0,fontSize:19}}>Latest enquiries</h2><Link className="gold" href="/admin/enquiries">View all</Link></div>{!enquiries.rows.length?<p style={{color:"var(--muted)"}}>No enquiries yet.</p>:enquiries.rows.map(e=><div key={e.id} style={{padding:"14px 0",borderBottom:"1px solid var(--line)"}}><strong>{e.full_name}</strong><p style={{color:"var(--muted)",fontSize:12,margin:"5px 0"}}>{e.service_interest} · {e.status}</p></div>)}</section>
   <section className="glass" style={{padding:22,borderRadius:18}}><div style={{display:"flex",justifyContent:"space-between"}}><h2 style={{margin:0,fontSize:19}}>Recent booking activity</h2><Link className="gold" href="/admin/bookings">View all</Link></div>{!bookings.rows.length?<p style={{color:"var(--muted)"}}>No booking requests yet.</p>:bookings.rows.map(b=><div key={b.id} style={{padding:"14px 0",borderBottom:"1px solid var(--line)"}}><strong>{b.id.slice(0,8).toUpperCase()}</strong><p style={{color:"var(--muted)",fontSize:12,margin:"5px 0"}}>{b.status.replaceAll("_"," ")}</p></div>)}</section>
  </div>
  <section style={{display:"flex",flexWrap:"wrap",gap:10,marginTop:24}}>{[["Services & pricing","/admin/services"],["Portfolio","/admin/portfolio"],["Enquiries","/admin/enquiries"],["Bookings","/admin/bookings"],["Projects","/admin/projects"],["Finance","/admin/finance"],["Staff & resources","/admin/resources"],["Client support & reviews","/admin/support"]].map(([label,href])=><Link key={href} href={href} className="glass" style={{padding:"13px 16px",borderRadius:10,fontSize:13}}>{label} ↗</Link>)}</section>
 </div></main>;
}
