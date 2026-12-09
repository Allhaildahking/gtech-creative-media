"use client";
import {useState} from "react";
export default function PortfolioItemActions({id,published}:{id:string;published:boolean}){
 const [busy,setBusy]=useState(false);const [message,setMessage]=useState("");
 async function toggle(){setBusy(true);setMessage("");try{const response=await fetch("/api/admin/portfolio/"+id,{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({isPublished:!published})});const data=await response.json();if(!response.ok)throw new Error(data.error||"Update failed.");window.location.reload();}catch(error){setMessage(error instanceof Error?error.message:"Update failed.");}finally{setBusy(false);}}
 async function remove(){if(!window.confirm("Delete this portfolio item and its media file?"))return;setBusy(true);setMessage("");try{const response=await fetch("/api/admin/portfolio/"+id,{method:"DELETE"});const data=await response.json();if(!response.ok)throw new Error(data.error||"Delete failed.");window.location.reload();}catch(error){setMessage(error instanceof Error?error.message:"Delete failed.");}finally{setBusy(false);}}
 return <div style={{display:"flex",gap:8,flexWrap:"wrap",alignItems:"center"}}><button className="quiet" type="button" disabled={busy} onClick={toggle}>{published?"Hide from gallery":"Publish"}</button><button className="quiet" type="button" disabled={busy} onClick={remove}>Delete</button>{message&&<small role="status" style={{color:"#f2a3a3"}}>{message}</small>}</div>;
}
