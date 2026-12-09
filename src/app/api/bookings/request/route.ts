import {NextResponse} from "next/server";
import {randomUUID} from "node:crypto";
import {z} from "zod";
import {createAdminClient} from "@/lib/supabase/admin";
import {createClient} from "@/lib/supabase/server";

const itemSchema=z.object({
 serviceId:z.string().uuid(),
 packageId:z.string().uuid(),
 quantity:z.number().int().min(1).max(100),
}).strict();
const daySchema=z.object({
 startsAt:z.string().datetime({offset:true}),
 endsAt:z.string().datetime({offset:true}),
 location:z.string().trim().min(3).max(300),
}).strict();
const schema=z.object({
 fullName:z.string().trim().min(2).max(100),
 email:z.string().trim().email().max(254),
 phone:z.string().trim().min(7).max(24),
 items:z.array(itemSchema).min(1).max(10),
 eventDays:z.array(daySchema).min(1).max(14),
 notes:z.string().trim().max(3000).default(""),
 subjectIsMinor:z.boolean().default(false),
 guardianName:z.string().trim().max(100).optional(),
 guardianRelationship:z.string().trim().max(80).optional(),
 guardianConfirmed:z.boolean().default(false),
}).strict();

export async function POST(request:Request){
 const session=await createClient();
 const {data:{user}}=await session.auth.getUser();
 if(!user)return NextResponse.json({error:"Start a guest session or sign in before booking."},{status:401});
 let body:unknown;
 try{body=await request.json();}catch{return NextResponse.json({error:"Invalid booking details."},{status:400});}
 const parsed=schema.safeParse(body);
 if(!parsed.success)return NextResponse.json({error:"Check the contact details, service lines and event schedule."},{status:400});
 const input=parsed.data;
 if(input.subjectIsMinor&&(!input.guardianConfirmed||!input.guardianName||!input.guardianRelationship))
  return NextResponse.json({error:"A parent or legal guardian must provide their name, relationship and confirmation for a minor."},{status:400});
 const eventDays=input.eventDays.map(day=>({startsAt:new Date(day.startsAt),endsAt:new Date(day.endsAt),location:day.location}));
 if(eventDays.some(day=>!Number.isFinite(day.startsAt.getTime())||!Number.isFinite(day.endsAt.getTime())||day.startsAt.getTime()<Date.now()+10*60*1000||day.endsAt<=day.startsAt))
  return NextResponse.json({error:"Every event day needs a future start time and an end time after the start."},{status:400});
 const sortedDays=[...eventDays].sort((a,b)=>a.startsAt.getTime()-b.startsAt.getTime());
 if(sortedDays.some((day,index)=>index>0&&day.startsAt<sortedDays[index-1].endsAt))
  return NextResponse.json({error:"Event day time windows cannot overlap. Add separate event days with non-overlapping times."},{status:400});

 const admin=createAdminClient();
 const serviceLines=[];
 for(const item of input.items){
  const [{data:service},{data:pkg}]=await Promise.all([
   admin.from("services").select("id,name,is_published").eq("id",item.serviceId).maybeSingle(),
   admin.from("service_packages").select("id,service_id,name,price_ngn,is_active,is_starting_price").eq("id",item.packageId).maybeSingle(),
  ]);
  if(!service?.is_published||!pkg?.is_active||pkg.service_id!==service.id)
   return NextResponse.json({error:"One of the selected service packages is no longer available. Refresh the catalogue and try again."},{status:409});
  serviceLines.push({service,package:pkg,quantity:item.quantity});
 }

 await admin.from("profiles").update({full_name:input.fullName,phone:input.phone}).eq("id",user.id);
 const projectId=randomUUID();
 const projectRef="GTECH-"+randomUUID().slice(0,8).toUpperCase();
 const serviceNames=[...new Set(serviceLines.map(line=>line.service.name))];
 const title=(serviceNames.join(" + ")+" · "+eventDays[0].startsAt.toLocaleDateString("en-NG",{timeZone:"Africa/Lagos"})).slice(0,180);
 const {error:projectError}=await admin.from("projects").insert({
  id:projectId,project_ref:projectRef,client_id:user.id,title,status:"enquiry",
  client_email:input.email.toLowerCase(),client_phone:input.phone,client_notes:input.notes,
  subject_is_minor:input.subjectIsMinor,guardian_name:input.subjectIsMinor?input.guardianName:null,
  guardian_relationship:input.subjectIsMinor?input.guardianRelationship:null,
  guardian_confirmed:input.subjectIsMinor&&input.guardianConfirmed,
 });
 if(projectError)return NextResponse.json({error:"Could not create your project request."},{status:500});

 const {error:servicesError}=await admin.from("project_services").insert(serviceLines.map(line=>({
  project_id:projectId,service_id:line.service.id,package_id:line.package.id,
  service_name_snapshot:line.service.name,package_name_snapshot:line.package.name,
  quoted_price_ngn:Number(line.package.price_ngn),quantity:line.quantity,
  details:{client_notes:input.notes,price_is_starting_price:line.package.is_starting_price},
 })));
 if(servicesError){await admin.from("projects").delete().eq("id",projectId);return NextResponse.json({error:"Could not save the selected service packages."},{status:500});}

 const {error:segmentsError}=await admin.from("event_segments").insert(eventDays.map((day,index)=>({
  project_id:projectId,label:"Event day "+(index+1),starts_at:day.startsAt.toISOString(),ends_at:day.endsAt.toISOString(),
  duration_pending:true,timezone:"Africa/Lagos",location_text:day.location,client_notes:input.notes,
 })));
 if(segmentsError){await admin.from("projects").delete().eq("id",projectId);return NextResponse.json({error:"Could not save the requested event schedule."},{status:500});}

 const {data:booking,error:bookingError}=await admin.from("booking_requests").insert({
  project_id:projectId,status:"pending_request",response_due_at:new Date(Date.now()+48*60*60*1000).toISOString(),
  deposit_required_ngn:0,
 }).select("id").single();
 if(bookingError||!booking){await admin.from("projects").delete().eq("id",projectId);return NextResponse.json({error:"Could not register your booking request."},{status:500});}

 await admin.from("booking_events").insert({booking_request_id:booking.id,from_status:null,to_status:"pending_request",actor_id:user.id,reason:"Client submitted a multi-service or multi-day booking request for management review."});
 const {data:availability,error:availabilityError}=await admin.rpc("preview_booking_availability",{p_client_id:user.id,p_project_id:projectId});
 const availabilityConfirmed=!availabilityError&&availability?.available===true;
 const daySummary=eventDays.map((day,index)=>"Day "+(index+1)+": "+day.startsAt.toLocaleString("en-NG",{timeZone:"Africa/Lagos"})+" at "+day.location).join("; ");
 const {error:waitlistError}=availabilityConfirmed?{error:null}:await admin.from("booking_waitlist").insert({booking_request_id:booking.id,project_id:projectId});
 const message=availabilityConfirmed
  ? "Your request "+projectRef+" has been received. The requested windows currently appear to have the required resources; GTECH will still confirm the quote and final schedule. No date is reserved and no payment is requested yet."
  : "Your request "+projectRef+" has been received for manual scheduling review. The requested resources are not currently confirmed, so GTECH will review the dates and contact you with availability or alternatives. "+(waitlistError?"Automatic waitlist registration is pending manual follow-up. ":"Your request has also been added to the availability waitlist. ")+"No date is reserved and no payment is requested yet.";
 await admin.from("notification_outbox").insert([
  {recipient_email:input.email.toLowerCase(),recipient_user_id:user.id,template_key:"booking_request_received",payload:{title:"GTECH received your booking request",message}},
  ...(process.env.GTECH_ADMIN_EMAIL?[{recipient_email:process.env.GTECH_ADMIN_EMAIL,template_key:"booking_request_admin",payload:{title:"New booking request",message:input.fullName+" requested "+serviceNames.join(", ")+". "+daySummary+". Project "+projectRef+"."}}]:[]),
 ]);
 return NextResponse.json({status:availabilityConfirmed?"pending_quote":"manual_review",availability:availability??null,projectId,projectRef,bookingRequestId:booking.id,message},{status:202});
}
