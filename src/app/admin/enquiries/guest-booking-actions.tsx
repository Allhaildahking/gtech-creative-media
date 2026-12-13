"use client";
import {useState} from "react";
export default function GuestBookingActions({id,status}:{id:string;status:string}){
 const [busy,setBusy]=useState(false);const [message,setMessage]=useState("");const [projectId,setProjectId]=useState("");
 async function act(action:"convert"|"contacted"|"closed"){
  setBusy(true);setMessage("");
  try{
   const response=await fetch("/api/admin/guest-bookings/"+id,{method:action==="convert"?"POST":"PATCH",headers:{"content-type":"application/json"},body:action==="convert"?undefined:JSON.stringify({status:action})});
   const data=await response.json();if(!response.ok)throw new Error(data.error||"Could not update guest request.");
   setMessage(action==="convert"?"Created account-free project "+data.projectRef+".": "Request marked "+action+".");if(action==="convert"&&data.projectId)setProjectId(data.projectId);
   if(action==="convert"||action==="closed")window.location.reload();
  }catch(error){setMessage(error instanceof Error?error.message:"Could not update guest request.");}
  finally{setBusy(false);}
 }
 return <div style={{display:"flex",gap:8,flexWrap:"wrap",marginTop:10}}>{!["converted","closed","spam"].includes(status)&&<button className="quiet" disabled={busy} onClick={()=>act("contacted")}>Mark contacted</button>}{!["converted","closed","spam"].includes(status)&&<button className="primary" disabled={busy} onClick={()=>act("convert")}>Create account-free project</button>}{!["converted","closed","spam"].includes(status)&&<button className="quiet" disabled={busy} onClick={()=>act("closed")}>Close</button>}{message&&<p role="status" style={{fontSize:12,color:"var(--gold)",width:"100%"}}>{message}{projectId&&<> <a className="gold" href={"/admin/projects/"+projectId}>Open project & create quote ↗</a></>}</p>}</div>;
}
