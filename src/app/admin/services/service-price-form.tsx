"use client";

import { FormEvent, useState } from "react";

export default function ServicePriceForm({packageId,price,starting}:{packageId:string;price:number;starting:boolean}) {
  const [value,setValue]=useState(String(price));
  const [from,setFrom]=useState(starting);
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  async function save(e:FormEvent<HTMLFormElement>){
    e.preventDefault();setBusy(true);setMessage("");
    try{
      const response=await fetch("/api/admin/services",{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({packageId,price:Number(value),isStartingPrice:from})});
      const data=await response.json();if(!response.ok)throw new Error(data.error||"Update failed.");
      setMessage("Saved");window.location.reload();
    }catch(err){setMessage(err instanceof Error?err.message:"Update failed.");}
    finally{setBusy(false);}
  }
  return <form onSubmit={save} style={{display:"grid",gap:8}}>
    <input className="field" aria-label="Package price in naira" type="number" min="0" step="100" required value={value} onChange={e=>setValue(e.target.value)}/>
    <label style={{display:"flex",gap:7,alignItems:"center",fontSize:11,color:"var(--muted)"}}><input type="checkbox" checked={from} onChange={e=>setFrom(e.target.checked)}/>Price is a starting price</label>
    <button className="quiet" disabled={busy} type="submit">{busy?"Saving…":"Save price"}</button>
    {message&&<span role="status" style={{fontSize:11,color:"var(--gold)"}}>{message}</span>}
  </form>;
}
