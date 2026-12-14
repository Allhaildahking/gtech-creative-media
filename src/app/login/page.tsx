"use client";
import {FormEvent,useState} from "react";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {neonAuthClient} from "@/lib/neon-auth/client";
export default function LoginPage(){
 const router=useRouter();const [email,setEmail]=useState("");const [password,setPassword]=useState("");const [message,setMessage]=useState("");const [busy,setBusy]=useState(false);
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setBusy(true);setMessage("");
  try{
   const {error}=await neonAuthClient.signIn.email({email:email.trim().toLowerCase(),password});
   if(error)throw error;
   const response=await fetch("/api/account/profile",{cache:"no-store"});
   if(!response.ok)throw new Error("We could not verify your management access.");
   const profile=await response.json() as {role?:string};
   if(!["admin","manager"].includes(profile.role??""))throw new Error("This sign-in is for GTECH management. Customers can book without creating an account.");
   router.push("/admin");
  }catch(error){setMessage(error instanceof Error?error.message:"Unable to sign in.");}
  finally{setBusy(false);}
 }
 return <main className="shell" style={{minHeight:"100vh",display:"grid",placeItems:"center",padding:24}}><section className="glass" style={{width:"min(440px,100%)",borderRadius:22,padding:32}}><Link href="/" className="gold" style={{fontSize:12,letterSpacing:".16em"}}>GTECH CREATIVE MEDIA</Link><h1 style={{fontSize:36,margin:"28px 0 8px"}}>Management sign in.</h1><p style={{color:"var(--muted)",lineHeight:1.6}}>For Golden and authorised GTECH managers only.</p><form onSubmit={submit} style={{display:"grid",gap:14,marginTop:28}}><label style={{display:"grid",gap:7,fontSize:13}}>Email<input required type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} className="field"/></label><label style={{display:"grid",gap:7,fontSize:13}}>Password<input required type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} className="field"/></label>{message&&<p role="alert" style={{color:"#f2a3a3",fontSize:13}}>{message}</p>}<button disabled={busy} className="primary" type="submit">{busy?"Signing in…":"Sign in"}</button></form><p style={{color:"var(--muted)",fontSize:13,marginTop:14}}><Link className="gold" href="/forgot-password">Forgot password?</Link></p><p style={{color:"var(--muted)",fontSize:12,marginTop:22}}>Need a booking? <Link className="gold" href="/book">Request a booking without an account</Link></p></section></main>;
}
