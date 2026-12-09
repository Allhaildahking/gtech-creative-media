"use client";
import {useState} from "react";
export default function PendingPayment({id,hasProof}:{id:string;hasProof:boolean}){
 const [busy,setBusy]=useState(false);const [message,setMessage]=useState("");
 async function act(status:"succeeded"|"failed"){setBusy(true);setMessage("");try{const r=await fetch("/api/admin/payments/"+id,{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({status})});const d=await r.json();if(!r.ok)throw new Error(d.error||"Update failed.");setMessage("Updated");window.location.reload();}catch(e){setMessage(e instanceof Error?e.message:"Update failed.");}finally{setBusy(false);}}
 return <div style={{display:"flex",gap:10,alignItems:"center",flexWrap:"wrap"}}>{hasProof&&<a className="gold" href={"/api/admin/payments/"+id+"/proof"} target="_blank" rel="noreferrer">View transfer proof ↗</a>}<button className="quiet" disabled={busy} onClick={()=>act("succeeded")}>Verify transfer</button><button className="quiet" disabled={busy} onClick={()=>act("failed")}>Reject</button>{message&&<span style={{fontSize:12,color:"var(--gold)"}}>{message}</span>}</div>;
}
