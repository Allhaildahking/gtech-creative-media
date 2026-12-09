"use client";
import {useState} from "react";
export default function ChangeRequestEditor({id,type}:{id:string;type:string}){
 const [note,setNote]=useState("");const [busy,setBusy]=useState(false);const [message,setMessage]=useState("");
 async function decide(approved:boolean){if(type==="reschedule"&&approved&&!window.confirm("Approve the request for coordination? This does not automatically move the event or reallocate staff/equipment."))return;setBusy(true);try{const r=await fetch("/api/admin/change-requests/"+id,{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({approved,reviewNote:note})});const d=await r.json();if(!r.ok)throw new Error(d.error||"Could not save decision.");setMessage("Saved");window.location.reload();}catch(e){setMessage(e instanceof Error?e.message:"Could not save decision.");}finally{setBusy(false);}}
 return <div style={{display:"grid",gap:8}}><textarea className="field" rows={2} placeholder="Internal note / client response" value={note} onChange={e=>setNote(e.target.value)}/><div style={{display:"flex",gap:8}}><button className="primary" disabled={busy} onClick={()=>decide(true)}>Approve</button><button className="quiet" disabled={busy} onClick={()=>decide(false)}>Reject</button></div>{message&&<span style={{fontSize:12,color:"var(--gold)"}}>{message}</span>}</div>;
}
