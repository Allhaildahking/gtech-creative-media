"use client";
import {useState,type FormEvent} from "react";
type ConsentOption={id:string;project_id:string;evidence_note:string|null};
export default function PortfolioUploadForm({consents}:{consents:ConsentOption[]}){
 const [title,setTitle]=useState("");const [category,setCategory]=useState("Photography");const [description,setDescription]=useState("");const [altText,setAltText]=useState("");const [published,setPublished]=useState(false);const [sourceType,setSourceType]=useState("owned");const [consentId,setConsentId]=useState("");const [file,setFile]=useState<File|null>(null);const [busy,setBusy]=useState(false);const [message,setMessage]=useState("");
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(!file)return;if(sourceType==="client_consent"&&!consentId){setMessage("Select an active portfolio consent first.");return;}setBusy(true);setMessage("");
  try{
   const body=new FormData();body.set("title",title);body.set("category",category);body.set("description",description);body.set("altText",altText);body.set("isPublished",String(published));body.set("sourceType",sourceType);body.set("consentId",consentId);body.set("file",file);
   const response=await fetch("/api/admin/portfolio",{method:"POST",body});const data=await response.json();if(!response.ok)throw new Error(data.error||"Upload failed.");
   setMessage("Portfolio item saved.");setTitle("");setDescription("");setAltText("");setFile(null);setConsentId("");window.location.reload();
  }catch(error){setMessage(error instanceof Error?error.message:"Upload failed.");}finally{setBusy(false);}
 }
 return <form onSubmit={submit} className="glass" style={{padding:22,borderRadius:18,display:"grid",gap:12}}>
  <h2 style={{margin:0}}>Add approved work</h2>
  <label className="form-label">Title<input className="field" required minLength={2} maxLength={120} value={title} onChange={e=>setTitle(e.target.value)}/></label>
  <label className="form-label">Category<select className="field" value={category} onChange={e=>setCategory(e.target.value)}><option>Photography</option><option>Weddings</option><option>Events</option><option>Brand & product</option><option>Film & cinematography</option><option>Content creation</option><option>Graphic design</option></select></label>
  <label className="form-label">Description<textarea className="field" rows={2} maxLength={1000} value={description} onChange={e=>setDescription(e.target.value)}/></label>
  <label className="form-label">Image description (alt text)<input className="field" required minLength={5} maxLength={240} value={altText} onChange={e=>setAltText(e.target.value)} placeholder="Describe what the image shows"/></label>
  <label className="form-label">Media ownership<select className="field" value={sourceType} onChange={e=>{setSourceType(e.target.value);setConsentId("");setPublished(false);}}><option value="owned">GTECH-owned / original work</option><option value="client_consent">Client work (requires recorded portfolio consent)</option></select></label>
  {sourceType==="client_consent"&&<label className="form-label">Recorded portfolio consent<select className="field" required value={consentId} onChange={e=>setConsentId(e.target.value)}><option value="">Choose active consent</option>{consents.map(consent=><option key={consent.id} value={consent.id}>Project {consent.project_id.slice(0,8)} · {consent.evidence_note||"Portfolio permission recorded"}</option>)}</select>{!consents.length&&<small style={{color:"var(--muted)"}}>No active portfolio consent records are available. Obtain and record client permission first.</small>}</label>}
  <label className="form-label">Media file<input className="field" required type="file" accept="image/jpeg,image/png,image/webp,video/mp4" onChange={e=>setFile(e.target.files?.[0]??null)}/><small style={{color:"var(--muted)"}}>JPG, PNG, WebP or MP4 · maximum 50 MB</small></label>
  <label style={{display:"flex",gap:8,alignItems:"center",fontSize:13,color:"var(--muted)"}}><input type="checkbox" checked={published} onChange={e=>setPublished(e.target.checked)}/>Publish immediately</label>
  <button className="primary" disabled={busy||!file||(sourceType==="client_consent"&&!consentId)}>{busy?"Uploading…":"Save portfolio item"}</button>
  {message&&<p role="status" style={{fontSize:12,color:"var(--gold)"}}>{message}</p>}
 </form>;
}
