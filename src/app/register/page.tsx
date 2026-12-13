"use client";

import {FormEvent,useState} from "react";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {neonAuthClient} from "@/lib/neon-auth/client";

type Step="signup"|"verify"|"verified";

export default function RegisterPage(){
 const router=useRouter();
 const [name,setName]=useState("");const [email,setEmail]=useState("");const [phone,setPhone]=useState("");const [password,setPassword]=useState("");const [otp,setOtp]=useState("");const [step,setStep]=useState<Step>("signup");const [message,setMessage]=useState("");const [busy,setBusy]=useState(false);

 async function finishRegistration(){
  const response=await fetch("/api/account/profile",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({phone:phone.trim()})});
  if(response.status===401){setStep("verified");setMessage("Email verified. Sign in to continue.");return;}
  if(!response.ok)throw new Error("Your account is ready, but we couldn't save your phone number. Sign in and update your profile.");
  router.push("/account");
 }

 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setBusy(true);setMessage("");
  try{
   const {data,error}=await neonAuthClient.signUp.email({name:name.trim(),email:email.trim().toLowerCase(),password});
   if(error)throw error;
   if(data?.user&&!data.user.emailVerified){setStep("verify");setMessage("A verification code has been sent to your email. It expires after 15 minutes.");return;}
   await finishRegistration();
  }catch(error){setMessage(error instanceof Error?error.message:"Unable to create your account.");}
  finally{setBusy(false);}
 }

 async function verify(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setBusy(true);setMessage("");
  try{
   const {error}=await neonAuthClient.emailOtp.verifyEmail({email:email.trim().toLowerCase(),otp:otp.trim()});
   if(error)throw error;
   await finishRegistration();
  }catch(error){setMessage(error instanceof Error?error.message:"That verification code could not be accepted.");}
  finally{setBusy(false);}
 }

 async function resend(){
  setBusy(true);setMessage("");
  try{
   const {error}=await neonAuthClient.sendVerificationEmail({email:email.trim().toLowerCase(),callbackURL:window.location.origin+"/login"});
   if(error)throw error;
   setMessage("A fresh verification code has been sent. Check your inbox.");
  }catch(error){setMessage(error instanceof Error?error.message:"Could not resend the verification code.");}
  finally{setBusy(false);}
 }

 return <main className="shell" style={{minHeight:"100vh",display:"grid",placeItems:"center",padding:24}}><section className="glass" style={{width:"min(460px,100%)",borderRadius:22,padding:32}}>
  <Link href="/" className="gold" style={{fontSize:12,letterSpacing:".16em"}}>GTECH CREATIVE MEDIA</Link>
  <h1 style={{fontSize:36,margin:"28px 0 8px"}}>{step==="verify"?"Verify your email.":step==="verified"?"You're verified.":"Create your account."}</h1>
  <p style={{color:"var(--muted)",lineHeight:1.6}}>{step==="verify"?"Enter the one-time code sent to "+email+".":step==="verified"?"Your email address is confirmed. Sign in to open your client space.":"Keep your bookings, payments and project updates in one place."}</p>
  {step==="signup"?<form onSubmit={submit} style={{display:"grid",gap:13,marginTop:24}}>
   <label className="form-label">Full name<input required value={name} onChange={e=>setName(e.target.value)} className="field" autoComplete="name"/></label>
   <label className="form-label">Email<input required type="email" value={email} onChange={e=>setEmail(e.target.value)} className="field" autoComplete="email"/></label>
   <label className="form-label">Phone<input required type="tel" value={phone} onChange={e=>setPhone(e.target.value)} className="field" autoComplete="tel"/></label>
   <label className="form-label">Password<input required type="password" minLength={8} value={password} onChange={e=>setPassword(e.target.value)} className="field" autoComplete="new-password"/></label>
   <button disabled={busy} className="primary">{busy?"Creating account…":"Create account"}</button>
  </form>:step==="verify"?<form onSubmit={verify} style={{display:"grid",gap:13,marginTop:24}}>
   <label className="form-label">Verification code<input required inputMode="numeric" autoComplete="one-time-code" maxLength={8} value={otp} onChange={e=>setOtp(e.target.value)} className="field"/></label>
   <button disabled={busy||otp.trim().length<4} className="primary">{busy?"Verifying…":"Verify email"}</button>
   <button disabled={busy} type="button" className="quiet" onClick={resend}>Resend code</button>
  </form>:<div style={{marginTop:24}}><Link className="primary" href="/login">Go to sign in</Link></div>}
  {message&&<p role="status" style={{color:"var(--gold)",fontSize:13,marginTop:14}}>{message}</p>}
  <p style={{color:"var(--muted)",fontSize:13,marginTop:22}}>Already registered? <Link className="gold" href="/login">Sign in</Link></p>
 </section></main>;
}
