"use client";
import {useState} from "react";
export default function ReviewEditor({id,response}:{id:string;response:string}){
 const [value,setValue]=useState("approved");const [text,setText]=useState(response);const [busy,setBusy]=useState(false);const [message,setMessage]=useState("");
 async function save(){setBusy(true);try{const r=await fetch("/api/admin/reviews/"+id,{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({status:value,publicResponse:text})});const d=await r.json();if(!r.ok)throw new Error(d.error||"Moderation failed.");setMessage("Saved");window.location.reload();}catch(e){setMessage(e instanceof Error?e.message:"Moderation failed.");}finally{setBusy(false);}}
 return <div style={{display:"grid",gap:8}}><select className="field" value={value} onChange={e=>setValue(e.target.value)}><option value="approved">Approve and publish</option><option value="rejected">Reject</option><option value="hidden">Hide</option></select><textarea className="field" rows={2} placeholder="Optional public response" value={text} onChange={e=>setText(e.target.value)}/><button className="quiet" disabled={busy} onClick={save}>Save moderation</button>{message&&<span style={{fontSize:12,color:"var(--gold)"}}>{message}</span>}</div>;
}
