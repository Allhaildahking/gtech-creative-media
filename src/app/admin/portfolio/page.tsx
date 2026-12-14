import Link from "next/link";
import {redirect} from "next/navigation";
import {getNeonAdminContext} from "@/lib/auth/neon-context";
import {query} from "@/lib/db/pool";
import {createPrivateDownloadUrl} from "@/lib/storage/r2";
import PortfolioUploadForm from "./portfolio-upload-form";
import PortfolioItemActions from "./portfolio-item-actions";
export const dynamic="force-dynamic";
export default async function PortfolioAdminPage(){
 const context=await getNeonAdminContext();if(!context)redirect("/admin");
 const [items,consents]=await Promise.all([
  query<{id:string;title:string;category:string;description:string;storage_path:string;media_type:string;is_published:boolean;created_at:Date}>("select id,title,category,description,storage_path,media_type,is_published,created_at from public.portfolio_items order by sort_order,created_at desc"),
  query<{id:string;project_id:string;evidence_note:string|null}>("select id,project_id,evidence_note from public.media_consents where purpose='portfolio' and granted=true and withdrawn_at is null order by created_at desc")
 ]);
 const bucket=process.env.R2_BUCKET_NAME;
 const media=await Promise.all(items.rows.map(async item=>{
  if(!bucket||!item.storage_path.startsWith("portfolio/"))return {...item,previewUrl:null};
  try{return {...item,previewUrl:(await createPrivateDownloadUrl({key:item.storage_path,fileName:item.title,inline:true})).url};}
  catch{return {...item,previewUrl:null};}
 }));
 return <main className="shell" style={{minHeight:"100vh",padding:"30px 0 80px"}}><div className="container"><Link href="/admin" className="gold">← Management</Link><h1 style={{fontSize:44,margin:"26px 0 8px"}}>Portfolio library</h1><p style={{color:"var(--muted)"}}>Only approved GTECH work should be uploaded. Client work requires an active, recorded portfolio consent. New items stay hidden unless you publish them.</p><div style={{display:"grid",gridTemplateColumns:"minmax(280px,.8fr) minmax(0,1.2fr)",gap:18,alignItems:"start",marginTop:24}}><PortfolioUploadForm consents={consents.rows}/><section className="glass" style={{padding:22,borderRadius:18}}><h2 style={{marginTop:0}}>Saved work</h2>{!media.length?<p style={{color:"var(--muted)"}}>No portfolio media yet.</p>:<div style={{display:"grid",gap:12}}>{media.map(item=><article key={item.id} style={{padding:14,border:"1px solid var(--line)",borderRadius:12}}><div style={{display:"flex",justifyContent:"space-between",gap:10}}><strong>{item.title}</strong><span className="gold" style={{fontSize:11}}>{item.is_published?"Published":"Hidden"}</span></div><p style={{fontSize:12,color:"var(--muted)"}}>{item.category} · {item.media_type}</p>{item.previewUrl&&<a href={item.previewUrl} target="_blank" rel="noreferrer" className="gold">Preview media ↗</a>}<PortfolioItemActions id={item.id} published={item.is_published}/></article>)}</div>}</section></div></div></main>;
}
