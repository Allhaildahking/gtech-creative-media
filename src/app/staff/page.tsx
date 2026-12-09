import Link from "next/link";
import {redirect} from "next/navigation";
import {createClient} from "@/lib/supabase/server";
import StaffTaskStatus from "./task-status";
import LeaveForm from "./leave-form";
export const dynamic="force-dynamic";
export default async function StaffPage(){
 const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();if(!user)redirect("/login");
 const {data:profile}=await supabase.from("profiles").select("role,full_name").eq("id",user.id).maybeSingle();if(profile?.role!=="staff")redirect("/account");
 const [{data:tasks},{data:leave}] = await Promise.all([
  supabase.from("project_tasks").select("id,project_id,title,description,status,due_at").eq("assigned_to",user.id).order("due_at",{ascending:true}),
  supabase.from("staff_leave_requests").select("id,status,starts_at,ends_at,reason").eq("staff_user_id",user.id).order("created_at",{ascending:false}).limit(10)
 ]);
 const projectIds=[...new Set((tasks??[]).map(t=>t.project_id))];
 const {data:projects}=projectIds.length?await supabase.from("projects").select("id,project_ref,title,status").in("id",projectIds):{data:[]};
 const map=new Map((projects??[]).map(p=>[p.id,p]));
 return <main className="shell" style={{minHeight:"100vh",padding:"30px 0 80px"}}><div className="container"><header style={{display:"flex",justifyContent:"space-between",gap:12}}><Link href="/" className="gold">GTECH · TEAM SPACE</Link><form action="/auth/signout" method="post"><button className="quiet">Sign out</button></form></header><section style={{paddingBlock:55}}><p className="gold" style={{fontSize:11,letterSpacing:".2em"}}>STAFF WORKSPACE</p><h1 style={{fontSize:48,margin:"10px 0"}}>Your assignments.</h1><p style={{color:"var(--muted)"}}>Welcome, {profile.full_name||"team member"}. Only projects assigned to you are shown here.</p></section><div style={{display:"grid",gap:12}}>{!tasks?.length?<section className="glass" style={{padding:22,borderRadius:16}}>No tasks assigned right now.</section>:tasks.map(t=>{const p=map.get(t.project_id);return <article key={t.id} className="glass" style={{padding:20,borderRadius:16}}><p className="gold" style={{fontSize:11}}>{p?.project_ref||"PROJECT"}</p><h2 style={{margin:"5px 0"}}>{t.title}</h2><p style={{color:"var(--muted)",fontSize:13}}>{p?.title} · {p?.status?.replaceAll("_"," ")}</p><p style={{fontSize:13,lineHeight:1.7}}>{t.description||"No additional instructions."}</p><p style={{fontSize:12,color:"var(--muted)"}}>Deadline: {t.due_at?new Date(t.due_at).toLocaleString("en-NG",{timeZone:"Africa/Lagos"}):"Not set"}</p><StaffTaskStatus id={t.id} status={t.status}/></article>})}</div><LeaveForm/><section className="glass" style={{padding:20,borderRadius:16,marginTop:16}}><h2 style={{marginTop:0,fontSize:18}}>Your leave requests</h2>{(leave??[]).map(item=><p key={item.id} style={{fontSize:12,color:"var(--muted)"}}>{new Date(item.starts_at).toLocaleString("en-NG",{timeZone:"Africa/Lagos"})} – {new Date(item.ends_at).toLocaleString("en-NG",{timeZone:"Africa/Lagos"})} · {item.status} · {item.reason}</p>)}</section></div></main>;
}
