import Link from "next/link";
import {redirect} from "next/navigation";
import {getNeonAdminContext} from "@/lib/auth/neon-context";
import {query} from "@/lib/db/pool";
export const dynamic="force-dynamic";
export default async function ProjectsPage(){
 const context=await getNeonAdminContext();if(!context)redirect("/admin");
 const {rows}=await query<{id:string;project_ref:string;title:string;status:string;client_email:string|null;created_at:Date}>("select id,project_ref,title,status,client_email,created_at from public.projects order by created_at desc limit 150");
 return <main className="shell" style={{minHeight:"100vh",padding:"30px 0 80px"}}><div className="container"><Link href="/admin" className="gold">← Management</Link><h1 style={{fontSize:44,margin:"26px 0 8px"}}>Projects</h1><p style={{color:"var(--muted)"}}>Active client work, bookings and delivery status.</p><div style={{display:"grid",gap:10,marginTop:26}}>{!rows.length?<section className="glass" style={{padding:22,borderRadius:16}}>No projects yet.</section>:rows.map(p=><Link key={p.id} href={"/admin/projects/"+p.id} className="glass" style={{padding:18,borderRadius:14,display:"flex",justifyContent:"space-between",gap:15,flexWrap:"wrap"}}><div><span className="gold" style={{fontSize:11}}>{p.project_ref}</span><h2 style={{fontSize:18,margin:"5px 0"}}>{p.title}</h2><p style={{color:"var(--muted)",fontSize:12,margin:0}}>{p.client_email||"Client email not set"}</p></div><span className="gold" style={{fontSize:12}}>{p.status.replaceAll("_"," ")} →</span></Link>)}</div></div></main>;
}
