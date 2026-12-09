"use client";
import {useState} from "react";
const statuses=["enquiry","quoted","booked","in_production","awaiting_review","delivery","completed","archived","cancelled","on_hold"];
export default function ProjectStatusForm({id,status}:{id:string;status:string}){
 const [value,setValue]=useState(status);const [busy,setBusy]=useState(false);const [message,setMessage]=useState("");
 async function save(){setBusy(true);setMessage("");try{const r=await fetch("/api/admin/projects/"+id,{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({status:value})});const d=await r.json();if(!r.ok)throw new Error(d.error||"Update failed.");setMessage("Saved");window.location.reload();}catch(e){setMessage(e instanceof Error?e.message:"Update failed.");}finally{setBusy(false);}}
 return <div style={{display:"flex",gap:8,alignItems:"center",flexWrap:"wrap"}}><select className="field" style={{maxWidth:220}} value={value} onChange={e=>setValue(e.target.value)}>{statuses.map(s=><option key={s}>{s}</option>)}</select><button className="quiet" disabled={busy||value===status} onClick={save}>{busy?"Saving…":"Update status"}</button>{message&&<span style={{fontSize:12,color:"var(--gold)"}}>{message}</span>}</div>;
}
