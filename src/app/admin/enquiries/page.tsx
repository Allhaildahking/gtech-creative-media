import Link from "next/link";
import {redirect} from "next/navigation";
import {getNeonAdminContext} from "@/lib/auth/neon-context";
import {query} from "@/lib/db/pool";
import EnquiryEditor from "./enquiry-editor";
export const dynamic="force-dynamic";
export default async function EnquiriesPage(){
 const context=await getNeonAdminContext();if(!context)redirect("/admin");
 const {rows}=await query<{id:string;reference:string;full_name:string;email:string;phone:string;service_interest:string;message:string;preferred_date:string|null;status:string;internal_notes:string;created_at:Date}>(
  "select id,reference,full_name,email,phone,service_interest,message,preferred_date,status,internal_notes,created_at from public.enquiries order by created_at desc limit 100");
 return <main className="shell" style={{minHeight:"100vh",padding:"30px 0 80px"}}><div className="container"><Link href="/admin" className="gold">← Management</Link><h1 style={{fontSize:44,margin:"26px 0 8px"}}>Enquiries</h1><p style={{color:"var(--muted)"}}>Website enquiries and follow-up status.</p><div style={{display:"grid",gap:14,marginTop:28}}>{!rows.length?<section className="glass" style={{padding:24,borderRadius:16}}>No enquiries received yet.</section>:rows.map(item=><article key={item.id} className="glass" style={{padding:22,borderRadius:16}}><div style={{display:"flex",justifyContent:"space-between",gap:16,flexWrap:"wrap"}}><div><span className="gold" style={{fontSize:11}}>{item.reference}</span><h2 style={{fontSize:20,margin:"6px 0"}}>{item.full_name}</h2><p style={{color:"var(--muted)",fontSize:13,margin:"4px 0"}}>{item.email} · {item.phone}</p></div><span style={{fontSize:12,color:"var(--gold)"}}>{item.status}</span></div><p style={{fontSize:13}}><strong>{item.service_interest}</strong>{item.preferred_date?" · "+item.preferred_date:""}</p><p style={{color:"var(--muted)",fontSize:13,lineHeight:1.7,whiteSpace:"pre-wrap"}}>{item.message}</p><EnquiryEditor id={item.id} status={item.status} notes={item.internal_notes}/></article>)}</div></div></main>;
}
