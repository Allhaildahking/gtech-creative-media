import Link from "next/link";
import { redirect } from "next/navigation";
import { getManagementContext } from "@/lib/auth/management";

export const dynamic = "force-dynamic";

export default async function AdminDashboard() {
  const context = await getManagementContext();
  if (!context) redirect("/login");
  const { supabase, profile } = context;
  if (profile.role === "finance") redirect("/admin/finance");

  const [enquiries, bookings, projects, invoices] = await Promise.all([
    supabase.from("enquiries").select("id,status,created_at,full_name,service_interest").order("created_at",{ascending:false}).limit(6),
    supabase.from("booking_requests").select("id,status,created_at").order("created_at",{ascending:false}).limit(6),
    supabase.from("projects").select("id,status",{count:"exact",head:true}),
    supabase.from("invoices").select("id,status,total_ngn",{count:"exact",head:true}),
  ]);

  const stats = [
    { label: "Projects", value: projects.count ?? 0, href: "/admin/projects" },
    { label: "Invoices", value: invoices.count ?? 0, href: "/admin/finance" },
    { label: "New enquiries", value: (enquiries.data ?? []).filter(x=>x.status==="new").length, href: "/admin/enquiries" },
    { label: "Pending bookings", value: (bookings.data ?? []).filter(x=>["slot_held","deposit_pending","deposit_verified_pending_approval","pending_request"].includes(x.status)).length, href: "/admin/bookings" },
  ];

  return <main className="shell" style={{ minHeight:"100vh", padding:"30px 0 80px" }}><div className="container">
    <header style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:18}}><Link href="/" className="gold" style={{letterSpacing:".16em",fontSize:12}}>GTECH · MANAGEMENT</Link><span style={{color:"var(--muted)",fontSize:12}}>{profile.full_name || context.user.email} · {profile.role}</span></header>
    <section style={{paddingBlock:60}}><p className="gold" style={{fontSize:11,letterSpacing:".2em"}}>OPERATIONS OVERVIEW</p><h1 style={{fontSize:"clamp(38px,6vw,66px)",margin:"10px 0"}}>Management desk.</h1><p style={{color:"var(--muted)"}}>Bookings, client work and business operations in one place.</p></section>
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(190px,1fr))",gap:12}}>{stats.map(s=><Link key={s.label} href={s.href} className="glass" style={{padding:22,borderRadius:16}}><p style={{color:"var(--muted)",fontSize:12,margin:0}}>{s.label}</p><strong style={{fontSize:36,display:"block",marginTop:10}}>{s.value}</strong><span className="gold" style={{fontSize:12}}>Open →</span></Link>)}</div>
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,340px),1fr))",gap:16,marginTop:24}}>
      <section className="glass" style={{padding:22,borderRadius:18}}><div style={{display:"flex",justifyContent:"space-between"}}><h2 style={{margin:0,fontSize:19}}>Latest enquiries</h2><Link className="gold" href="/admin/enquiries">View all</Link></div>{!enquiries.data?.length?<p style={{color:"var(--muted)"}}>No enquiries yet.</p>:enquiries.data.map(e=><div key={e.id} style={{padding:"14px 0",borderBottom:"1px solid var(--line)"}}><strong>{e.full_name}</strong><p style={{color:"var(--muted)",fontSize:12,margin:"5px 0"}}>{e.service_interest} · {e.status}</p></div>)}</section>
      <section className="glass" style={{padding:22,borderRadius:18}}><div style={{display:"flex",justifyContent:"space-between"}}><h2 style={{margin:0,fontSize:19}}>Recent booking activity</h2><Link className="gold" href="/admin/bookings">View all</Link></div>{!bookings.data?.length?<p style={{color:"var(--muted)"}}>No booking requests yet.</p>:bookings.data.map(b=><div key={b.id} style={{padding:"14px 0",borderBottom:"1px solid var(--line)"}}><strong>{b.id.slice(0,8).toUpperCase()}</strong><p style={{color:"var(--muted)",fontSize:12,margin:"5px 0"}}>{b.status.replaceAll("_"," ")}</p></div>)}</section>
    </div>
    <section style={{display:"flex",flexWrap:"wrap",gap:10,marginTop:24}}>{[["Services & pricing","/admin/services"],["Portfolio","/admin/portfolio"],["Enquiries","/admin/enquiries"],["Bookings","/admin/bookings"],["Projects","/admin/projects"],["Finance","/admin/finance"],["Staff & resources","/admin/resources"],["Client support & reviews","/admin/support"]].map(([label,href])=><Link key={href} href={href} className="glass" style={{padding:"13px 16px",borderRadius:10,fontSize:13}}>{label} ↗</Link>)}</section>
  </div></main>;
}
