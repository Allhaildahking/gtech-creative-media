"use client";
import {useState} from "react";
export default function DeliveryAccess({id,enabled}:{id:string;enabled:boolean}){
 const [busy,setBusy]=useState(false);const [message,setMessage]=useState("");
 async function toggle(){setBusy(true);setMessage("");try{const r=await fetch("/api/admin/deliveries/"+id,{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({downloadEnabled:!enabled})});const d=await r.json();if(!r.ok)throw new Error(d.error||"Could not change access.");setMessage("Saved");window.location.reload();}catch(e){setMessage(e instanceof Error?e.message:"Could not change access.");}finally{setBusy(false);}}
 return <div style={{display:"flex",gap:8,alignItems:"center"}}><button className="quiet" disabled={busy} onClick={toggle}>{busy?"Saving…":enabled?"Lock downloads":"Release downloads"}</button><span style={{fontSize:11,color:"var(--gold)"}}>{message}</span></div>;
}
