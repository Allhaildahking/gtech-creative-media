"use client";
import {useState,type FormEvent} from "react";

export default function PortfolioUploadForm(){
 const [title,setTitle]=useState("");const [category,setCategory]=useState("Photography");const [description,setDescription]=useState("");const [altText,setAltText]=useState("");const [published,setPublished]=useState(false);const [file,setFile]=useState<File|null>(null);const [busy,setBusy]=useState(false);const [message,setMessage]=useState("");
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(!file)return;setBusy(true);setMessage("");
  try{
   const body=new FormData();body.set("title",title);body.set("category",category);body.set("description",description);body.set("altText",altText);body.set("isPublished",String(published));body.set("file",file);
   const response=await fetch("/api/admin/portfolio",{method:"POST",body});const data=await response.json();if(!response.ok)throw new Error(data.error||"Upload failed.");
   setMessage("Portfolio item saved.");setTitle("");setDescription("");setAltText("");setFile(null);window.location.reload();
  }catch(error){setMessage(error instanceof Error?error.message:"Upload failed.");}finally{setBusy(false);}
 }
 return <form onSubmit={submit} className="glass" style={{padding:22,borderRadius:18,display:"grid",gap:12}}>
  <h2 style={{margin:0}}>Add approved work</h2>
  <label className="form-label">Title<input className="field" required minLength={2} maxLength={120} value={title} onChange={e=>setTitle(e.target.value)}/></label>
  <label className="form-label">Category<select className="field" value={category} onChange={e=>setCategory(e.target.value)}><option>Photography</option><option>Weddings</option><option>Events</option><option>Brand & product</option><option>Film & cinematography</option><option>Content creation</option><option>Graphic design</option></select></label>
  <label className="form-label">Description<textarea className="field" rows={2} maxLength={1000} value={description} onChange={e=>setDescription(e.target.value)}/></label>
  <label className="form-label">Image description (alt text)<input className="field" required minLength={5} maxLength={240} value={altText} onChange={e=>setAltText(e.target.value)} placeholder="Describe what the image shows"/></label>
  <label className="form-label">Media file<input className="field" required type="file" accept="image/jpeg,image/png,image/webp,video/mp4" onChange={e=>setFile(e.target.files?.[0]??null)}/><small style={{color:"var(--muted)"}}>JPG, PNG, WebP or MP4 · maximum 50 MB</small></label>
  <label style={{display:"flex",gap:8,alignItems:"center",fontSize:13,color:"var(--muted)"}}><input type="checkbox" checked={published} onChange={e=>setPublished(e.target.checked)}/>Publish immediately</label>
  <button className="primary" disabled={busy||!file}>{busy?"Uploading…":"Save portfolio item"}</button>
  {message&&<p role="status" style={{fontSize:12,color:"var(--gold)"}}>{message}</p>}
 </form>;
}
