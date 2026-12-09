import Link from "next/link";
import {redirect} from "next/navigation";
import {getAdminContext} from "@/lib/auth/management";
import {createAdminClient} from "@/lib/supabase/admin";
import PortfolioUploadForm from "./portfolio-upload-form";
import PortfolioItemActions from "./portfolio-item-actions";
export const dynamic="force-dynamic";
export default async function PortfolioAdminPage(){
 const context=await getAdminContext();if(!context)redirect("/admin");
 const admin=createAdminClient();
 const [{data:items},{data:consents}]=await Promise.all([
  admin.from("portfolio_items").select("id,title,category,description,storage_path,media_type,is_published,created_at").order("sort_order").order("created_at",{ascending:false}),
  admin.from("media_consents").select("id,project_id,evidence_note").eq("purpose","portfolio").eq("granted",true).is("withdrawn_at",null).order("created_at",{ascending:false}),
 ]);
 return <main className="shell" style={{minHeight:"100vh",padding:"30px 0 80px"}}><div className="container"><Link href="/admin" className="gold">← Management</Link><h1 style={{fontSize:44,margin:"26px 0 8px"}}>Portfolio library</h1><p style={{color:"var(--muted)"}}>Only approved GTECH work should be uploaded. Client work requires an active, recorded portfolio consent. New items stay hidden unless you publish them.</p><div style={{display:"grid",gridTemplateColumns:"minmax(280px,.8fr) minmax(0,1.2fr)",gap:18,alignItems:"start",marginTop:24}}><PortfolioUploadForm consents={consents??[]}/><section className="glass" style={{padding:22,borderRadius:18}}><h2 style={{marginTop:0}}>Saved work</h2>{!items?.length?<p style={{color:"var(--muted)"}}>No portfolio media yet. Upload GTECH-approved photos or videos to build the public gallery.</p>:<div style={{display:"grid",gap:12}}>{items.map(item=><article key={item.id} style={{padding:14,border:"1px solid var(--line)",borderRadius:12}}><div style={{display:"flex",justifyContent:"space-between",gap:10}}><strong>{item.title}</strong><span className="gold" style={{fontSize:11}}>{item.is_published?"Published":"Hidden"}</span></div><p style={{fontSize:12,color:"var(--muted)"}}>{item.category} · {item.media_type}</p><PortfolioItemActions id={item.id} published={item.is_published}/></article>)}</div>}</section></div></div></main>;
}
