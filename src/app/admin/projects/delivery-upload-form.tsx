"use client";
import {FormEvent,useState} from "react";
import {createClient} from "@/lib/supabase/client";
export default function DeliveryUploadForm({projectId}:{projectId:string}){
 const [title,setTitle]=useState("");const [file,setFile]=useState<File|null>(null);const [days,setDays]=useState("30");const [busy,setBusy]=useState(false);const [message,setMessage]=useState("");
 async function submit(e:FormEvent){e.preventDefault();if(!file)return;setBusy(true);setMessage("");try{
  const init=await fetch("/api/admin/projects/"+projectId+"/deliveries/upload-url",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({fileName:file.name,contentType:file.type,size:file.size})});
  const signed=await init.json();if(!init.ok)throw new Error(signed.error||"Could not prepare upload.");
  const supabase=createClient();const {error:uploadError}=await supabase.storage.from("client-deliveries").uploadToSignedUrl(signed.path,signed.token,file,{contentType:file.type,upsert:false});
  if(uploadError)throw new Error(uploadError.message);
  const saved=await fetch("/api/admin/projects/"+projectId+"/deliveries",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({title,storagePrefix:signed.path,expiryDays:Number(days)})});
  const data=await saved.json();if(!saved.ok)throw new Error(data.error||"Upload completed but delivery could not be registered.");
  setMessage("Delivery uploaded. Downloads remain locked until the invoice balance is fully paid.");window.location.reload();
 }catch(e){setMessage(e instanceof Error?e.message:"Upload failed.");}finally{setBusy(false);}}
 return <form onSubmit={submit} style={{display:"grid",gap:10,padding:16,border:"1px solid var(--line)",borderRadius:12}}><h3 style={{margin:0}}>Upload final delivery</h3><label className="form-label">Gallery / file title<input className="field" required value={title} onChange={e=>setTitle(e.target.value)}/></label><label className="form-label">Media file (max 1 GB)<input className="field" type="file" required accept="image/jpeg,image/png,image/webp,video/mp4,application/pdf,application/zip" onChange={e=>setFile(e.target.files?.[0]??null)}/></label><label className="form-label">Private gallery expiry (days)<input className="field" type="number" min="1" max="365" value={days} onChange={e=>setDays(e.target.value)}/></label><button className="primary" disabled={busy||!file}>{busy?"Uploading…":"Upload securely"}</button>{message&&<p role="status" style={{fontSize:12,color:"var(--gold)"}}>{message}</p>}</form>;
}
