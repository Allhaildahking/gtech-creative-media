"use client";
import {useState} from "react";
export default function BookingActions({id,status}:{id:string;status:string}){
 const [busy,setBusy]=useState(false);const [message,setMessage]=useState("");
 async function act(action:"approve"|"reject"){
  const reason=action==="reject"?window.prompt("Reason for rejecting this booking?"):undefined;
  if(action==="reject"&&!reason)return;
  if(action==="approve"&&!window.confirm("Confirm this booking? The verified deposit and active resource hold will be checked again."))return;
  setBusy(true);setMessage("");
  try{const r=await fetch("/api/admin/bookings/"+id,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action,reason})});const d=await r.json();if(!r.ok)throw new Error(d.error||"Booking update failed.");setMessage(action==="approve"?"Booking confirmed.":"Booking rejected.");window.location.reload();}
  catch(e){setMessage(e instanceof Error?e.message:"Booking update failed.");}finally{setBusy(false);}
 }
 return <div style={{display:"flex",gap:8,flexWrap:"wrap",alignItems:"center"}}>{status==="deposit_verified_pending_approval"&&<button className="primary" disabled={busy} onClick={()=>act("approve")}>Approve booking</button>}{!["confirmed","in_progress","completed","cancelled","rejected","expired"].includes(status)&&<button className="quiet" disabled={busy} onClick={()=>act("reject")}>Reject</button>}{message&&<span role="status" style={{fontSize:12,color:"var(--gold)"}}>{message}</span>}</div>;
}
