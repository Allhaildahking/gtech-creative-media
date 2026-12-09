"use client";
import { FormEvent,useState } from "react";
const statuses=["new","contacted","quoted","converted","closed","spam"];
export default function EnquiryEditor({id,status,notes}:{id:string;status:string;notes:string}){
 const [next,setNext]=useState(status);const [text,setText]=useState(notes);const [busy,setBusy]=useState(false);const [message,setMessage]=useState("");
 async function save(e:FormEvent){e.preventDefault();setBusy(true);setMessage("");try{const r=await fetch("/api/admin/enquiries/"+id,{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({status:next,internalNotes:text})});const d=await r.json();if(!r.ok)throw new Error(d.error||"Update failed");setMessage("Saved");}catch(err){setMessage(err instanceof Error?err.message:"Update failed");}finally{setBusy(false);}}
 return <form onSubmit={save} style={{display:"grid",gap:9,borderTop:"1px solid var(--line)",paddingTop:15}}><label className="form-label">Follow-up status<select className="field" value={next} onChange={e=>setNext(e.target.value)}>{statuses.map(s=><option key={s}>{s}</option>)}</select></label><label className="form-label">Internal notes<textarea className="field" rows={2} value={text} onChange={e=>setText(e.target.value)}/></label><div style={{display:"flex",gap:12,alignItems:"center"}}><button className="quiet" type="submit" disabled={busy}>{busy?"Saving…":"Save enquiry"}</button><span role="status" style={{fontSize:12,color:"var(--gold)"}}>{message}</span></div></form>;
}
