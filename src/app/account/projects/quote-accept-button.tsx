"use client";
import {useState} from "react";
import {useRouter} from "next/navigation";
export default function QuoteAcceptButton({id}:{id:string}){
 const router=useRouter();const [busy,setBusy]=useState(false);const [message,setMessage]=useState("");
 async function accept(){if(!window.confirm("Accept this quote? GTECH will then check the requested resources and, if available, create a 15-minute hold with the 60% deposit invoice."))return;setBusy(true);setMessage("");try{const r=await fetch("/api/client/quotes/"+id+"/accept",{method:"POST"});const d=await r.json();if(!r.ok)throw new Error(d.error||"Could not accept quote.");setMessage(d.message||"Quote accepted.");router.refresh();}catch(e){setMessage(e instanceof Error?e.message:"Could not accept quote.");}finally{setBusy(false);}}
 return <div style={{display:"grid",gap:8}}><button className="primary" disabled={busy} onClick={accept}>{busy?"Checking availability…":"Accept quote & check availability"}</button>{message&&<p role="status" style={{fontSize:12,color:"var(--gold)"}}>{message}</p>}</div>;
}
