"use client";
import {useState,type FormEvent} from "react";
import {createClient} from "@/lib/supabase/client";
export default function AccountClaimForm({initialEmail,initialName,initialPhone}:{initialEmail:string;initialName:string;initialPhone:string}){
 const [email,setEmail]=useState(initialEmail);const [name,setName]=useState(initialName);const [phone,setPhone]=useState(initialPhone);const [password,setPassword]=useState("");const [confirm,setConfirm]=useState("");const [busy,setBusy]=useState(false);const [message,setMessage]=useState("");
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setMessage("");
  if(password.length<8){setMessage("Use a password with at least 8 characters.");return;}
  if(password!==confirm){setMessage("The passwords do not match.");return;}
  setBusy(true);
  try{
   const supabase=createClient();
   const {error}=await supabase.auth.updateUser({email:email.trim().toLowerCase(),password,data:{full_name:name.trim(),phone:phone.trim()}});
   if(error)throw error;
   setMessage("A confirmation email has been sent. Confirm the email address to secure permanent access to this project.");
  }catch(error){setMessage(error instanceof Error?error.message:"Could not secure this guest account. If this email already has an account, sign in before booking and contact GTECH to link this request.");}
  finally{setBusy(false);}
 }
 return <form onSubmit={submit} className="glass" style={{padding:22,borderRadius:18,marginTop:18,display:"grid",gap:12}}><h2 style={{margin:0}}>Keep access to your project</h2><p style={{fontSize:13,color:"var(--muted)",lineHeight:1.6}}>This booking started as a guest session. Add a password and confirm your email so you can return to your project from another device.</p><label className="form-label">Email<input className="field" type="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label><label className="form-label">Full name<input className="field" required value={name} onChange={e=>setName(e.target.value)}/></label><label className="form-label">Phone<input className="field" required value={phone} onChange={e=>setPhone(e.target.value)}/></label><label className="form-label">Create password<input className="field" type="password" minLength={8} required autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)}/></label><label className="form-label">Confirm password<input className="field" type="password" minLength={8} required autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)}/></label><button className="primary" disabled={busy}>{busy?"Sending confirmation…":"Secure my account"}</button>{message&&<p role="status" style={{fontSize:12,color:"var(--gold)",lineHeight:1.6}}>{message}</p>}</form>;
}
