"use client";
import {useState} from "react";
export default function LeaveReview({id}:{id:string}){
 const [busy,setBusy]=useState(false);const [message,setMessage]=useState("");
 async function decide(status:"approved"|"rejected"){setBusy(true);setMessage("");try{const r=await fetch("/api/admin/leave/"+id,{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({status})});const d=await r.json();if(!r.ok)throw new Error(d.error||"Could not update.");setMessage("Saved");window.location.reload();}catch(e){setMessage(e instanceof Error?e.message:"Could not update.");}finally{setBusy(false);}}
 return <div style={{display:"flex",gap:8,alignItems:"center"}}><button className="quiet" disabled={busy} onClick={()=>decide("approved")}>Approve</button><button className="quiet" disabled={busy} onClick={()=>decide("rejected")}>Reject</button>{message&&<span style={{fontSize:11,color:"var(--gold)"}}>{message}</span>}</div>;
}
