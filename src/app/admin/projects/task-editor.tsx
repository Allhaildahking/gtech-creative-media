"use client";
import {useState} from "react";
const states=["pending","in_progress","under_review","completed","on_hold"];
export default function TaskEditor({id,status,assignee}:{id:string;status:string;assignee:string|null}){
 const [value,setValue]=useState(status);const [busy,setBusy]=useState(false);const [message,setMessage]=useState("");
 async function save(){setBusy(true);try{const r=await fetch("/api/admin/tasks/"+id,{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({status:value,assignedTo:assignee})});const d=await r.json();if(!r.ok)throw new Error(d.error||"Update failed.");setMessage("Saved");}catch(e){setMessage(e instanceof Error?e.message:"Update failed.");}finally{setBusy(false);}}
 return <div style={{display:"flex",gap:8,alignItems:"center",flexWrap:"wrap"}}><select className="field" style={{maxWidth:180}} value={value} onChange={e=>setValue(e.target.value)}>{states.map(s=><option key={s}>{s}</option>)}</select><button className="quiet" disabled={busy||value===status} onClick={save}>{busy?"Saving…":"Update task"}</button>{message&&<span style={{fontSize:11,color:"var(--gold)"}}>{message}</span>}</div>;
}
