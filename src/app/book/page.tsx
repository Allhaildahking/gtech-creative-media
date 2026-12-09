"use client";
import Link from "next/link";
import {FormEvent,useEffect,useMemo,useState} from "react";
import {useRouter} from "next/navigation";
import {createClient} from "@/lib/supabase/client";

type Package={id:string;name:string;price_ngn:number;is_starting_price:boolean;duration_minutes:number|null};
type Service={id:string;name:string;description:string;starting_price_ngn:number;default_duration_minutes:number;duration_is_configured:boolean;service_packages:Package[]};
type BookingItem={serviceId:string;packageId:string;quantity:string};
type EventDay={date:string;start:string;end:string;location:string;availableStarts?:string[];availabilityMessage?:string;availabilityCheckedAt?:string;checkedDurationMinutes?:number};

export default function BookingPage(){
 const router=useRouter();
 const [services,setServices]=useState<Service[]>([]);
 const [items,setItems]=useState<BookingItem[]>([{serviceId:"",packageId:"",quantity:"1"}]);
 const [days,setDays]=useState<EventDay[]>([{date:"",start:"10:00",end:"11:00",location:""}]);
 const [loading,setLoading]=useState(true);const [busy,setBusy]=useState(false);const [checkingDay,setCheckingDay]=useState<number|null>(null);const [message,setMessage]=useState("");const [manual,setManual]=useState(false);
 const [name,setName]=useState("");const [email,setEmail]=useState("");const [phone,setPhone]=useState("");
 const [subjectIsMinor,setSubjectIsMinor]=useState(false);const [guardianName,setGuardianName]=useState("");const [guardianRelationship,setGuardianRelationship]=useState("");const [guardianConfirmed,setGuardianConfirmed]=useState(false);const [notes,setNotes]=useState("");
 const supabase=useMemo(()=>createClient(),[]);

 useEffect(()=>{let alive=true;(async()=>{const {data,error}=await supabase.from("services").select("id,name,description,starting_price_ngn,default_duration_minutes,duration_is_configured,service_packages(id,name,price_ngn,is_starting_price,duration_minutes)").eq("is_published",true).order("name");if(alive){if(!error)setServices((data??[]) as Service[]);else setMessage("Service catalogue is temporarily unavailable.");setLoading(false);}})();return()=>{alive=false;};},[supabase]);

 function updateItem(index:number,key:keyof BookingItem,value:string){setItems(old=>old.map((item,i)=>i===index?{...item,[key]:value,...(key==="serviceId"?{packageId:""}:{})}:item));setDays(old=>old.map(day=>({...day,availableStarts:undefined,availabilityMessage:undefined,availabilityCheckedAt:undefined,checkedDurationMinutes:undefined})));}
 function updateDay(index:number,key:keyof EventDay,value:string){setDays(old=>old.map((day,i)=>i===index?{...day,[key]:value,availableStarts:undefined,availabilityMessage:undefined,availabilityCheckedAt:undefined}:day));}
 function estimatedDuration(){const durations=items.map(item=>{const service=services.find(entry=>entry.id===item.serviceId);const pkg=service?.service_packages.find(entry=>entry.id===item.packageId);return Number(pkg?.duration_minutes??service?.default_duration_minutes??60);}).filter(value=>Number.isFinite(value)&&value>0);return Math.max(15,...durations);}
 function addMinutes(time:string,minutes:number){const [hours,mins]=time.split(":").map(Number);const total=hours*60+mins+minutes;return String(Math.floor(total/60)%24).padStart(2,"0")+":"+String(total%60).padStart(2,"0");}
 async function checkAvailability(index:number){const day=days[index];if(!day?.date){setMessage("Choose an event date before checking availability.");return;}if(items.some(item=>!item.serviceId||!item.packageId||Number(item.quantity)<1)){setMessage("Choose a service, package and quantity before checking availability.");return;}setCheckingDay(index);setMessage("");try{const {data:{session}}=await supabase.auth.getSession();if(!session){const {error}=await supabase.auth.signInAnonymously({options:{data:{full_name:name,phone}}});if(error)throw new Error("Guest booking is not enabled on this environment yet. Please use the enquiry form while setup is completed.");}const durationMinutes=estimatedDuration();const response=await fetch("/api/bookings/availability",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({date:day.date,items:items.map(item=>({serviceId:item.serviceId,packageId:item.packageId,quantity:Number(item.quantity)}))})});const data=await response.json();if(!response.ok)throw new Error(data.error||"Availability could not be checked.");setDays(old=>old.map((entry,i)=>i===index?{...entry,availableStarts:Array.isArray(data.slots)?data.slots:[],availabilityMessage:data.reason??(data.available?"Select an available start time below.":"No online slots were found."),availabilityCheckedAt:data.checked_at,checkedDurationMinutes:Number(data.duration_minutes??durationMinutes)}:entry));}catch(error){setDays(old=>old.map((entry,i)=>i===index?{...entry,availabilityMessage:error instanceof Error?error.message:"Availability could not be checked."}:entry));}finally{setCheckingDay(null);}}
 function chooseAvailableStart(index:number,start:string){setDays(old=>old.map((day,i)=>i===index?{...day,start,end:addMinutes(start,day.checkedDurationMinutes??estimatedDuration())}:day));}

 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setBusy(true);setMessage("");setManual(false);
  try{
   if(items.some(item=>!item.serviceId||!item.packageId||Number(item.quantity)<1))throw new Error("Choose a service, package and quantity for every line.");
   if(days.some(day=>!day.date||!day.start||!day.end||!day.location.trim()))throw new Error("Complete the date, time window and location for every event day.");
   const eventDays=days.map(day=>{
    const startsAt=new Date(day.date+"T"+day.start+":00+01:00");
    const endsAt=new Date(day.date+"T"+day.end+":00+01:00");
    if(!Number.isFinite(startsAt.getTime())||!Number.isFinite(endsAt.getTime())||startsAt.getTime()<Date.now()+10*60*1000||endsAt<=startsAt)throw new Error("Each event day needs a future start and an end time after the start.");
    return {startsAt:startsAt.toISOString(),endsAt:endsAt.toISOString(),location:day.location.trim()};
   });
   const {data:{session}}=await supabase.auth.getSession();
   if(!session){
    const {error}=await supabase.auth.signInAnonymously({options:{data:{full_name:name,phone}}});
    if(error)throw new Error("Guest booking is not enabled on this environment yet. Please use the enquiry form while setup is completed.");
   }else if(session.user.is_anonymous){
    const {error}=await supabase.auth.updateUser({data:{full_name:name,phone}});
    if(error)throw error;
   }
   const response=await fetch("/api/bookings/request",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({
    fullName:name,email,phone,
    items:items.map(item=>({serviceId:item.serviceId,packageId:item.packageId,quantity:Number(item.quantity)})),
    eventDays,notes,subjectIsMinor,guardianName,guardianRelationship,guardianConfirmed
   })});
   const data=await response.json();if(!response.ok)throw new Error(data.error||"Could not create booking request.");
   if(data.status==="manual_review"){setManual(true);setMessage(data.message);return;}
   setMessage(data.message+" Your project reference is "+data.projectRef+".");
   router.push("/account?booking=created");
  }catch(error){setMessage(error instanceof Error?error.message:"Unable to submit booking.");}
  finally{setBusy(false);}
 }

 return <main className="shell" style={{minHeight:"100vh",padding:"30px 0 80px"}}><div className="container"><Link href="/" className="gold" style={{fontSize:12,letterSpacing:".16em"}}>GTECH CREATIVE MEDIA</Link>
  <div style={{maxWidth:760,paddingTop:55}}><p className="gold" style={{fontSize:11,letterSpacing:".2em"}}>BOOKING REQUEST</p><h1 style={{fontSize:"clamp(40px,7vw,72px)",lineHeight:1,letterSpacing:"-.055em",margin:"16px 0"}}>Let&apos;s plan your<br/>next moment.</h1><p style={{color:"var(--muted)",lineHeight:1.7}}>Combine services into one project and add each event day with its own time window and location. GTECH confirms the final quote, duration and resource availability before a booking is approved.</p><p style={{fontSize:13,color:"var(--muted)"}}>Already have an account? <Link href="/login" className="gold">Sign in before booking</Link> so your projects stay together.</p></div>
  <form onSubmit={submit} className="glass" style={{maxWidth:760,borderRadius:22,padding:"clamp(20px,4vw,34px)",display:"grid",gap:15,marginTop:28}}>
   <h2 style={{margin:0,fontSize:20}}>Your details</h2><div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(210px,1fr))",gap:12}}><label className="form-label">Full name<input className="field" required value={name} onChange={e=>setName(e.target.value)} autoComplete="name"/></label><label className="form-label">Phone / WhatsApp<input className="field" required type="tel" value={phone} onChange={e=>setPhone(e.target.value)} autoComplete="tel"/></label></div><label className="form-label">Email<input className="field" required type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email"/></label>
   <label style={{display:"flex",gap:8,alignItems:"center",fontSize:13,color:"var(--muted)"}}><input type="checkbox" checked={subjectIsMinor} onChange={e=>setSubjectIsMinor(e.target.checked)}/>This booking includes someone under 18</label>
   {subjectIsMinor&&<div style={{display:"grid",gap:10,padding:14,border:"1px solid var(--line)",borderRadius:12}}><p style={{fontSize:12,color:"var(--muted)",margin:0}}>A parent or legal guardian must confirm permission before a minor is photographed or filmed.</p><label className="form-label">Parent / guardian full name<input className="field" required value={guardianName} onChange={e=>setGuardianName(e.target.value)}/></label><label className="form-label">Relationship to the minor<input className="field" required value={guardianRelationship} onChange={e=>setGuardianRelationship(e.target.value)}/></label><label style={{display:"flex",gap:8,alignItems:"center",fontSize:12,color:"var(--muted)"}}><input type="checkbox" required checked={guardianConfirmed} onChange={e=>setGuardianConfirmed(e.target.checked)}/>I am the parent or legal guardian and confirm permission for the session.</label></div>}
   <h2 style={{margin:"12px 0 0",fontSize:20}}>Services for this project</h2>{loading?<p style={{color:"var(--muted)"}}>Loading services…</p>:items.map((item,index)=>{const selected=services.find(service=>service.id===item.serviceId);return <div key={index} style={{display:"grid",gridTemplateColumns:"minmax(0,1.3fr) minmax(0,1.3fr) 90px auto",gap:9,alignItems:"end",padding:14,border:"1px solid var(--line)",borderRadius:12}}><label className="form-label">Service<select className="field" required value={item.serviceId} onChange={e=>updateItem(index,"serviceId",e.target.value)}><option value="">Choose service</option>{services.map(service=><option key={service.id} value={service.id}>{service.name}</option>)}</select></label><label className="form-label">Package<select className="field" required value={item.packageId} onChange={e=>updateItem(index,"packageId",e.target.value)} disabled={!selected?.service_packages.length}><option value="">Choose package</option>{(selected?.service_packages??[]).map(pkg=><option key={pkg.id} value={pkg.id}>{pkg.name} · ₦{Number(pkg.price_ngn).toLocaleString("en-NG")}{pkg.is_starting_price?"+":""}</option>)}</select></label><label className="form-label">Qty<input className="field" type="number" min="1" max="100" required value={item.quantity} onChange={e=>updateItem(index,"quantity",e.target.value)}/></label><button className="quiet" type="button" disabled={items.length===1} onClick={()=>setItems(old=>old.filter((_,i)=>i!==index))}>Remove</button>{selected&&<p style={{gridColumn:"1/-1",fontSize:12,color:"var(--muted)",margin:0}}>{selected.description}</p>}</div>})}
   <button className="quiet" type="button" disabled={loading||items.length>=10} onClick={()=>setItems(old=>[...old,{serviceId:"",packageId:"",quantity:"1"}])}>+ Add another service</button>
   <h2 style={{margin:"12px 0 0",fontSize:20}}>Event schedule</h2>{days.map((day,index)=><div key={index} style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",gap:10,padding:14,border:"1px solid var(--line)",borderRadius:12}}><div style={{gridColumn:"1/-1",display:"flex",justifyContent:"space-between",alignItems:"center"}}><strong style={{fontSize:13}}>Event day {index+1}</strong><button className="quiet" type="button" disabled={days.length===1} onClick={()=>setDays(old=>old.filter((_,i)=>i!==index))}>Remove day</button></div><label className="form-label">Date<input className="field" type="date" required min={new Date().toISOString().slice(0,10)} value={day.date} onChange={e=>updateDay(index,"date",e.target.value)}/></label><label className="form-label">Start time (WAT)<input className="field" type="time" required value={day.start} onChange={e=>updateDay(index,"start",e.target.value)}/></label><label className="form-label">End time (WAT)<input className="field" type="time" required value={day.end} onChange={e=>updateDay(index,"end",e.target.value)}/></label><label className="form-label" style={{gridColumn:"1/-1"}}>Location for this day<input className="field" required minLength={3} maxLength={300} value={day.location} onChange={e=>updateDay(index,"location",e.target.value)} placeholder="Area, city or venue"/></label><div style={{gridColumn:"1/-1",display:"grid",gap:9}}><button className="quiet" type="button" disabled={checkingDay!==null||loading||!day.date||items.some(item=>!item.serviceId||!item.packageId)} onClick={()=>checkAvailability(index)}>{checkingDay===index?"Checking staff & equipment…":"Check available times"}</button>{day.availabilityMessage&&<p role="status" style={{fontSize:12,color:day.availableStarts?.length?"var(--gold)":"var(--muted)",margin:0,lineHeight:1.6}}>{day.availabilityMessage}{day.checkedDurationMinutes?" Estimated coverage: "+day.checkedDurationMinutes+" minutes.":""}</p>}{!!day.availableStarts?.length&&<div style={{display:"flex",flexWrap:"wrap",gap:8}}>{day.availableStarts.map(slot=><button key={slot} type="button" className={day.start===slot?"primary":"quiet"} onClick={()=>chooseAvailableStart(index,slot)} style={{padding:"8px 12px",fontSize:12}}>{slot}</button>)}</div>}</div></div>)}
   <button className="quiet" type="button" disabled={days.length>=14} onClick={()=>setDays(old=>[...old,{date:"",start:"10:00",end:"11:00",location:""}])}>+ Add another event day</button>
   <label className="form-label">Project notes<textarea className="field" rows={4} maxLength={3000} value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Event details, coverage requirements, preferred deliverables…"/></label>
   {message&&<p role="status" style={{color:manual?"var(--gold)":"#f2a3a3",fontSize:13,lineHeight:1.6}}>{message} {manual&&<Link href="/account" className="gold">Open client space</Link>}</p>}
   <button className="primary" disabled={busy||loading||!services.length} type="submit">{busy?"Submitting request…":"Request booking"}</button>
   <p style={{fontSize:11,color:"var(--muted)",lineHeight:1.6,margin:0}}>No payment is taken at this step. Your preferred dates are not reserved until a quote is accepted, the 15-minute resource hold is created, the 60% deposit is verified and GTECH approves the booking. Guest checkout is supported; an account isn&apos;t required.</p>
  </form>
 </div></main>;
}
