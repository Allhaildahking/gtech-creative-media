"use client";
import {FormEvent,useState} from "react";
export default function ServicePriceForm({packageId,price,starting,inclusions,active}:{packageId:string;price:number;starting:boolean;inclusions:string[];active:boolean}){
 const [value,setValue]=useState(String(price));const [from,setFrom]=useState(starting);const [activeState,setActiveState]=useState(active);const [items,setItems]=useState(inclusions.join("\n"));const [message,setMessage]=useState("");const [busy,setBusy]=useState(false);
 async function save(e:FormEvent<HTMLFormElement>){
  e.preventDefault();setBusy(true);setMessage("");
  try{
   const response=await fetch("/api/admin/services",{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({packageId,price:Number(value),isStartingPrice:from,isActive:activeState,inclusions:items.split("\n").map(s=>s.trim()).filter(Boolean)})});
   const data=await response.json();if(!response.ok)throw new Error(data.error||"Update failed.");
   setMessage("Saved");window.location.reload();
  }catch(error){setMessage(error instanceof Error?error.message:"Update failed.");}
  finally{setBusy(false);}
 }
 return <form onSubmit={save} style={{display:"grid",gap:8}}>
  <input className="field" aria-label="Package price in naira" type="number" min="0" step="100" required value={value} onChange={e=>setValue(e.target.value)}/>
  <label style={{display:"flex",gap:7,alignItems:"center",fontSize:11,color:"var(--muted)"}}><input type="checkbox" checked={from} onChange={e=>setFrom(e.target.checked)}/>Price is a starting price</label>
  <label style={{display:"flex",gap:7,alignItems:"center",fontSize:11,color:"var(--muted)"}}><input type="checkbox" checked={activeState} onChange={e=>setActiveState(e.target.checked)}/>Package is active</label>
  <label className="form-label">Package inclusions (one per line)<textarea className="field" rows={3} value={items} onChange={e=>setItems(e.target.value)}/></label>
  <button className="quiet" disabled={busy} type="submit">{busy?"Saving…":"Save package"}</button>
  {message&&<span role="status" style={{fontSize:11,color:"var(--gold)"}}>{message}</span>}
 </form>;
}
