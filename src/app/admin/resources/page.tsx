import Link from "next/link";
import {redirect} from "next/navigation";
import {getAdminContext} from "@/lib/auth/management";
import ResourceCreateForm from "./resource-create-form";
import AvailabilityForm from "./availability-form";
import BlockForm from "./block-form";
export const dynamic="force-dynamic";
export default async function ResourcesPage(){
 const context=await getAdminContext();if(!context)redirect("/admin");
 const [resources,staff,availability,blocks]=await Promise.all([
  context.supabase.from("resources").select("id,name,kind,description,is_active,resource_skills(skill)").order("kind").order("name"),
  context.supabase.from("staff_profiles").select("user_id,title,is_active,profiles(full_name)").order("title"),
  context.supabase.from("resource_weekly_availability").select("id,resource_id,day_of_week,starts_at,ends_at").order("day_of_week"),
  context.supabase.from("resource_allocations").select("id,resource_id,label,allocation_kind,starts_at,ends_at").in("allocation_kind",["manual_block","maintenance"]).is("released_at",null).order("starts_at")
 ]);
 return <main className="shell" style={{minHeight:"100vh",padding:"30px 0 80px"}}><div className="container"><Link href="/admin" className="gold">← Management</Link><h1 style={{fontSize:44,margin:"26px 0 8px"}}>Staff & resources</h1><p style={{color:"var(--muted)"}}>Only active, skilled resources can be recommended for booking assignments.</p><div style={{display:"grid",gridTemplateColumns:"minmax(0,1fr) minmax(280px,.8fr)",gap:18,marginTop:26,alignItems:"start"}}><section className="glass" style={{padding:22,borderRadius:18}}><h2 style={{marginTop:0}}>Resource register</h2>{!resources.data?.length?<p style={{color:"var(--muted)"}}>No resources added yet.</p>:resources.data.map(r=><article key={r.id} style={{padding:"14px 0",borderBottom:"1px solid var(--line)"}}><strong>{r.name}</strong><span className="gold" style={{fontSize:11,marginLeft:10}}>{r.kind}</span><p style={{color:"var(--muted)",fontSize:12,margin:"5px 0"}}>{r.description}</p><p style={{color:"var(--muted)",fontSize:11,margin:0}}>{(r.resource_skills??[]).map(x=>x.skill).join(" · ")||"No skills set"}</p>{(availability.data??[]).filter(a=>a.resource_id===r.id).map(a=><p key={a.id} style={{fontSize:11,color:"var(--muted)",margin:"5px 0"}}>{["Sun","Mon","Tue","Wed","Thu","Fri","Sat"][a.day_of_week]} · {String(a.starts_at).slice(0,5)}–{String(a.ends_at).slice(0,5)}</p>)}{r.kind==="staff"&&<AvailabilityForm resourceId={r.id}/>}</article>)}}</section><ResourceCreateForm/></div><section className="glass" style={{padding:22,borderRadius:18,marginTop:18}}><h2 style={{marginTop:0}}>Staff directory</h2>{(staff.data??[]).map(s=><p key={s.user_id} style={{fontSize:13}}>{s.profiles?.full_name||"Staff"} · {s.title} · {s.is_active?"Active":"Inactive"}</p>)}</section><section className="glass" style={{padding:22,borderRadius:18,marginTop:18}}><h2 style={{marginTop:0}}>Current blocks & maintenance</h2>{!blocks.data?.length?<p style={{color:"var(--muted)"}}>No manual blocks or maintenance windows.</p>:blocks.data.map(b=><p key={b.id} style={{fontSize:12,color:"var(--muted)"}}>{b.label} · {b.allocation_kind} · {new Date(b.starts_at).toLocaleString("en-NG",{timeZone:"Africa/Lagos"})} – {new Date(b.ends_at).toLocaleString("en-NG",{timeZone:"Africa/Lagos"})}</p>)}</section></div></main>;
}
