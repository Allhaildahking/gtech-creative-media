"use client";
import {FormEvent,useState} from "react";
export default function ServiceDurationForm({serviceId,duration,configured}:{serviceId:string;duration:number;configured:boolean}){
 const [value,setValue]=useState(String(duration));const [busy,setBusy]=useState(false);const [message,setMessage]=useState("");
 async function save(e:FormEvent){e.preventDefault();setBusy(true);setMessage("");try{const r=await fetch("/api/admin/services/duration",{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({serviceId,durationMinutes:Number(value)})});const d=await r.json();if(!r.ok)throw new Error(d.error||"Save failed.");setMessage("Duration saved");window.location.reload();}catch(err){setMessage(err instanceof Error?err.message:"Save failed.");}finally{setBusy(false);}}
 return <form onSubmit={save} style={{display:"flex",gap:8,alignItems:"center",flexWrap:"wrap",marginTop:12}}><label style={{fontSize:12,color:"var(--muted)"}}>Default coverage (minutes)<input className="field" style={{width:130}} type="number" min="15" max="1440" step="15" value={value} onChange={e=>setValue(e.target.value)} required/></label><button className="quiet" type="submit" disabled={busy}>{busy?"Saving…":configured?"Update duration":"Set duration"}</button>{message&&<span style={{fontSize:11,color:"var(--gold)"}}>{message}</span>}</form>;
}
