"use client";
import Link from "next/link";
import {FormEvent,useEffect,useMemo,useState} from "react";
import {useRouter} from "next/navigation";
import {createClient} from "@/lib/supabase/client";

type Package={id:string;name:string;price_ngn:number;is_starting_price:boolean;duration_minutes:number|null};
type Service={id:string;name:string;description:string;starting_price_ngn:number;default_duration_minutes:number;duration_is_configured:boolean;service_packages:Package[]};

export default function BookingPage(){
 const router=useRouter();const [services,setServices]=useState<Service[]>([]);const [serviceId,setServiceId]=useState("");const [packageId,setPackageId]=useState("");
 const [loading,setLoading]=useState(true);const [busy,setBusy]=useState(false);const [message,setMessage]=useState("");const [manual,setManual]=useState(false);
 const [name,setName]=useState("");const [email,setEmail]=useState("");const [phone,setPhone]=useState("");const [subjectIsMinor,setSubjectIsMinor]=useState(false);const [guardianName,setGuardianName]=useState("");const [guardianRelationship,setGuardianRelationship]=useState("");const [guardianConfirmed,setGuardianConfirmed]=useState(false);const [date,setDate]=useState("");const [time,setTime]=useState("10:00");const [location,setLocation]=useState("");const [notes,setNotes]=useState("");
 const supabase=useMemo(()=>createClient(),[]);
 const selected=services.find(s=>s.id===serviceId);const packages=selected?.service_packages??[];
 const selectedPackage=packages.find(p=>p.id===packageId);

 useEffect(()=>{let alive=true;(async()=>{const {data,error}=await supabase.from("services").select("id,name,description,starting_price_ngn,default_duration_minutes,duration_is_configured,service_packages(id,name,price_ngn,is_starting_price,duration_minutes)").eq("is_published",true).order("name");if(alive){if(!error)setServices((data??[]) as Service[]);else setMessage("Service catalogue is temporarily unavailable.");setLoading(false);}})();return()=>{alive=false;};},[supabase]);

 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setBusy(true);setMessage("");setManual(false);
  try{
   if(!selected||!selectedPackage)throw new Error("Choose a service and package.");
   const startsAt=new Date(date+"T"+time+":00+01:00");
   if(!Number.isFinite(startsAt.getTime())||startsAt.getTime()<=Date.now())throw new Error("Choose a future event date and time.");
   const {data:{session}}=await supabase.auth.getSession();
   if(!session){
    const {error}=await supabase.auth.signInAnonymously({options:{data:{full_name:name,phone}}});
    if(error)throw new Error("Guest booking is not enabled on this environment yet. Please use the enquiry form while setup is completed.");
   }else if(session.user.is_anonymous){
    const {error}=await supabase.auth.updateUser({data:{full_name:name,phone}});
    if(error)throw error;
   }
   const response=await fetch("/api/bookings/request",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({fullName:name,email,phone,serviceId,packageId,startsAt:startsAt.toISOString(),location,notes,subjectIsMinor,guardianName,guardianRelationship,guardianConfirmed})});
   const data=await response.json();if(!response.ok)throw new Error(data.error||"Could not create booking request.");
   if(data.status==="manual_review"){setManual(true);setMessage(data.message);return;}
   setMessage(data.message+" Your project reference is "+data.projectRef+".");
   router.push("/account?booking=created");
  }catch(error){setMessage(error instanceof Error?error.message:"Unable to submit booking.");}
  finally{setBusy(false);}
 }

 return <main className="shell" style={{minHeight:"100vh",padding:"30px 0 80px"}}><div className="container"><Link href="/" className="gold" style={{fontSize:12,letterSpacing:".16em"}}>GTECH CREATIVE MEDIA</Link>
  <div style={{maxWidth:760,paddingTop:55}}><p className="gold" style={{fontSize:11,letterSpacing:".2em"}}>BOOKING REQUEST</p><h1 style={{fontSize:"clamp(40px,7vw,72px)",lineHeight:1,letterSpacing:"-.055em",margin:"16px 0"}}>Let's plan your<br/>next moment.</h1><p style={{color:"var(--muted)",lineHeight:1.7}}>Choose a service, package and preferred time. Your booking is only confirmed after the deposit is verified and GTECH approves the schedule.</p></div>
  <form onSubmit={submit} className="glass" style={{maxWidth:760,borderRadius:22,padding:"clamp(20px,4vw,34px)",display:"grid",gap:15,marginTop:28}}>
   <h2 style={{margin:0,fontSize:20}}>Your details</h2><div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(210px,1fr))",gap:12}}><label className="form-label">Full name<input className="field" required value={name} onChange={e=>setName(e.target.value)} autoComplete="name"/></label><label className="form-label">Phone / WhatsApp<input className="field" required type="tel" value={phone} onChange={e=>setPhone(e.target.value)} autoComplete="tel"/></label></div><label className="form-label">Email<input className="field" required type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email"/></label>
   <label style={{display:"flex",gap:8,alignItems:"center",fontSize:13,color:"var(--muted)"}}><input type="checkbox" checked={subjectIsMinor} onChange={e=>setSubjectIsMinor(e.target.checked)}/>This booking includes someone under 18</label>
   {subjectIsMinor&&<div style={{display:"grid",gap:10,padding:14,border:"1px solid var(--line)",borderRadius:12}}><p style={{fontSize:12,color:"var(--muted)",margin:0}}>A parent or legal guardian must confirm permission before a minor is photographed or filmed.</p><label className="form-label">Parent / guardian full name<input className="field" required value={guardianName} onChange={e=>setGuardianName(e.target.value)}/></label><label className="form-label">Relationship to the minor<input className="field" required value={guardianRelationship} onChange={e=>setGuardianRelationship(e.target.value)}/></label><label style={{display:"flex",gap:8,alignItems:"center",fontSize:12,color:"var(--muted)"}}><input type="checkbox" required checked={guardianConfirmed} onChange={e=>setGuardianConfirmed(e.target.checked)}/>I am the parent or legal guardian and confirm permission for the session.</label></div>}
   <h2 style={{margin:"12px 0 0",fontSize:20}}>What do you need?</h2>{loading?<p style={{color:"var(--muted)"}}>Loading services…</p>:<><label className="form-label">Service<select className="field" required value={serviceId} onChange={e=>{setServiceId(e.target.value);setPackageId("");}}><option value="">Choose a service</option>{services.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>{selected&&<p style={{color:"var(--muted)",fontSize:13,margin:"-6px 0 0"}}>{selected.description}</p>}<label className="form-label">Package<select className="field" required value={packageId} onChange={e=>setPackageId(e.target.value)} disabled={!packages.length}><option value="">Choose a package</option>{packages.map(p=><option key={p.id} value={p.id}>{p.name} · ₦{Number(p.price_ngn).toLocaleString("en-NG")}{p.is_starting_price?"+":""}</option>)}</select></label>{selectedPackage&&<p className="gold" style={{fontSize:13,margin:0}}>Package price: ₦{Number(selectedPackage.price_ngn).toLocaleString("en-NG")}{selectedPackage.is_starting_price?"+":""} · 60% deposit applies</p>}</>}
   <h2 style={{margin:"12px 0 0",fontSize:20}}>Preferred schedule</h2><div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",gap:12}}><label className="form-label">Date<input className="field" type="date" required min={new Date().toISOString().slice(0,10)} value={date} onChange={e=>setDate(e.target.value)}/></label><label className="form-label">Start time (WAT)<input className="field" type="time" required value={time} onChange={e=>setTime(e.target.value)}/></label></div><label className="form-label">Event / shoot location<input className="field" required minLength={3} maxLength={300} value={location} onChange={e=>setLocation(e.target.value)} placeholder="Area, city or venue"/></label><label className="form-label">Anything else we should know?<textarea className="field" rows={4} maxLength={3000} value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Coverage details, event type, preferred deliverables…"/></label>
   {message&&<p role="status" style={{color:manual?"var(--gold)":"#f2a3a3",fontSize:13,lineHeight:1.6}}>{message}</p>}
   <button className="primary" disabled={busy||loading||!services.length} type="submit">{busy?"Checking availability…":"Request booking"}</button>
   <p style={{fontSize:11,color:"var(--muted)",lineHeight:1.6,margin:0}}>No payment is taken at this step. If resources or duration need management review, GTECH receives a manual request instead of creating a false availability promise. Guest checkout is supported; an account isn't required.</p>
  </form>
 </div></main>;
}
