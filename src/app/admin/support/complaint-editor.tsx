"use client";
import {useState} from "react";
const states=["received","under_review","awaiting_client","in_progress","resolved","closed"];
export default function ComplaintEditor({id,status,note}:{id:string;status:string;note:string}){
 const [value,setValue]=useState(status);const [text,setText]=useState(note);const [busy,setBusy]=useState(false);const [message,setMessage]=useState("");
 async function save(){setBusy(true);try{const r=await fetch("/api/admin/complaints/"+id,{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({status:value,resolutionNote:text})});const d=await r.json();if(!r.ok)throw new Error(d.error||"Update failed.");setMessage("Saved");window.location.reload();}catch(e){setMessage(e instanceof Error?e.message:"Update failed.");}finally{setBusy(false);}}
 return <div style={{display:"grid",gap:8}}><select className="field" value={value} onChange={e=>setValue(e.target.value)}>{states.map(s=><option key={s}>{s}</option>)}</select><textarea className="field" rows={2} placeholder="Resolution / internal note" value={text} onChange={e=>setText(e.target.value)}/><button className="quiet" disabled={busy} onClick={save}>Save complaint</button>{message&&<span style={{fontSize:12,color:"var(--gold)"}}>{message}</span>}</div>;
}
