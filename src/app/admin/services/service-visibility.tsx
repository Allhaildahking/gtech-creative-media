"use client";
import {useState} from "react";
export default function ServiceVisibility({serviceId,published}:{serviceId:string;published:boolean}){
 const [value,setValue]=useState(published);const [busy,setBusy]=useState(false);const [message,setMessage]=useState("");
 async function toggle(){setBusy(true);try{const r=await fetch("/api/admin/services/visibility",{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({serviceId,isPublished:!value})});const d=await r.json();if(!r.ok)throw new Error(d.error||"Update failed.");setValue(!value);setMessage("Saved");window.location.reload();}catch(e){setMessage(e instanceof Error?e.message:"Update failed.");}finally{setBusy(false);}}
 return <div style={{display:"flex",gap:8,alignItems:"center",marginTop:10}}><button className="quiet" disabled={busy} onClick={toggle}>{busy?"Saving…":value?"Hide service":"Publish service"}</button>{message&&<span style={{fontSize:11,color:"var(--gold)"}}>{message}</span>}</div>;
}
