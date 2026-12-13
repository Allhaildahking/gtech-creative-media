import Link from "next/link";
import {redirect} from "next/navigation";
import {getNeonAppContext} from "@/lib/auth/neon-context";
import {query} from "@/lib/db/pool";
import StaffTaskStatus from "./task-status";
import LeaveForm from "./leave-form";
export const dynamic="force-dynamic";
export default async function StaffPage(){
 const context=await getNeonAppContext();if(!context)redirect("/login");
 if(context.profile.role!=="staff")redirect("/account");
 const [tasks,leave]=await Promise.all([
  query<{id:string;project_id:string;title:string;description:string|null;status:string;due_at:Date|null}>("select id,project_id,title,description,status,due_at from public.project_tasks where assigned_to=$1 order by due_at asc nulls last",[context.user.id]),
  query<{id:string;status:string;starts_at:Date;ends_at:Date;reason:string}>("select id,status,starts_at,ends_at,reason from public.staff_leave_requests where staff_user_id=$1 order by created_at desc limit 10",[context.user.id])
 ]);
 const projectIds=[...new Set(tasks.rows.map(t=>t.project_id))];
 const projects=projectIds.length?await query<{id:string;project_ref:string;title:string;status:string}>("select id,project_ref,title,status from public.projects where id=any($1::uuid[])",[projectIds]):{rows:[]};
 const map=new Map(projects.rows.map(p=>[p.id,p]));
 return <main className="shell" style={{minHeight:"100vh",padding:"30px 0 80px"}}><div className="container"><header style={{display:"flex",justifyContent:"space-between",gap:12}}><Link href="/" className="gold">GTECH · TEAM SPACE</Link><form action="/auth/signout" method="post"><button className="quiet">Sign out</button></form></header><section style={{paddingBlock:55}}><p className="gold" style={{fontSize:11,letterSpacing:".2em"}}>STAFF WORKSPACE</p><h1 style={{fontSize:48,margin:"10px 0"}}>Your assignments.</h1><p style={{color:"var(--muted)"}}>Welcome, {context.profile.full_name||"team member"}. Only projects assigned to you are shown here.</p></section><div style={{display:"grid",gap:12}}>{!tasks.rows.length?<section className="glass" style={{padding:22,borderRadius:16}}>No tasks assigned right now.</section>:tasks.rows.map(t=>{const p=map.get(t.project_id);return <article key={t.id} className="glass" style={{padding:20,borderRadius:16}}><p className="gold" style={{fontSize:11}}>{p?.project_ref||"PROJECT"}</p><h2 style={{margin:"5px 0"}}>{t.title}</h2><p style={{color:"var(--muted)",fontSize:13}}>{p?.title} · {p?.status?.replaceAll("_"," ")}</p><p style={{fontSize:13,lineHeight:1.7}}>{t.description||"No additional instructions."}</p><p style={{fontSize:12,color:"var(--muted)"}}>Deadline: {t.due_at?new Date(t.due_at).toLocaleString("en-NG",{timeZone:"Africa/Lagos"}):"Not set"}</p><StaffTaskStatus id={t.id} status={t.status}/></article>})}</div><LeaveForm/><section className="glass" style={{padding:20,borderRadius:16,marginTop:16}}><h2 style={{marginTop:0,fontSize:18}}>Your leave requests</h2>{leave.rows.map(item=><p key={item.id} style={{fontSize:12,color:"var(--muted)"}}>{new Date(item.starts_at).toLocaleString("en-NG",{timeZone:"Africa/Lagos"})} – {new Date(item.ends_at).toLocaleString("en-NG",{timeZone:"Africa/Lagos"})} · {item.status} · {item.reason}</p>)}</section></div></main>;
}
