import {NextResponse} from "next/server";
import {randomUUID} from "node:crypto";
import {z} from "zod";
import {createAdminClient} from "@/lib/supabase/admin";
import {createClient} from "@/lib/supabase/server";

const schema=z.object({
 fullName:z.string().trim().min(2).max(100),
 email:z.string().trim().email().max(254),
 phone:z.string().trim().min(7).max(24),
 serviceId:z.string().uuid(),
 packageId:z.string().uuid(),
 startsAt:z.string().datetime({offset:true}),
 location:z.string().trim().min(3).max(300),
 notes:z.string().trim().max(3000).default(""),
 subjectIsMinor:z.boolean().default(false),
 guardianName:z.string().trim().max(100).optional(),
 guardianRelationship:z.string().trim().max(80).optional(),
 guardianConfirmed:z.boolean().default(false),
}).strict();

export async function POST(request:Request){
 const session=await createClient();const {data:{user}}=await session.auth.getUser();
 if(!user)return NextResponse.json({error:"Start a guest session or sign in before booking."},{status:401});
 let body:unknown;try{body=await request.json()}catch{return NextResponse.json({error:"Invalid booking details."},{status:400})}
 const parsed=schema.safeParse(body);if(!parsed.success)return NextResponse.json({error:"Check the contact details, service, date and location."},{status:400});
 const input=parsed.data;const start=new Date(input.startsAt);
 if(input.subjectIsMinor&&(!input.guardianConfirmed||!input.guardianName||!input.guardianRelationship))
  return NextResponse.json({error:"A parent or legal guardian must provide their name, relationship and confirmation for a minor."},{status:400});
 if(!Number.isFinite(start.getTime())||start.getTime()<Date.now()+10*60*1000)return NextResponse.json({error:"Choose a future start time with at least ten minutes' notice."},{status:400});

 const admin=createAdminClient();
 const [{data:service},{data:pkg}]=await Promise.all([
  admin.from("services").select("id,name,default_duration_minutes,is_published").eq("id",input.serviceId).maybeSingle(),
  admin.from("service_packages").select("id,service_id,name,price_ngn,is_active,is_starting_price").eq("id",input.packageId).maybeSingle(),
 ]);
 if(!service?.is_published||!pkg?.is_active||pkg.service_id!==service.id)return NextResponse.json({error:"That service package is no longer available."},{status:409});

 await admin.from("profiles").update({full_name:input.fullName,phone:input.phone}).eq("id",user.id);
 const projectId=randomUUID();const projectRef="GTECH-"+randomUUID().slice(0,8).toUpperCase();
 const provisionalEnd=new Date(start.getTime()+60*60000);
 const title=service.name+" · "+start.toLocaleDateString("en-NG",{timeZone:"Africa/Lagos"});
 const {error:projectError}=await admin.from("projects").insert({
  id:projectId,project_ref:projectRef,client_id:user.id,title,status:"enquiry",
  client_email:input.email.toLowerCase(),client_phone:input.phone,client_notes:input.notes,
  subject_is_minor:input.subjectIsMinor,guardian_name:input.subjectIsMinor?input.guardianName:null,
  guardian_relationship:input.subjectIsMinor?input.guardianRelationship:null,guardian_confirmed:input.subjectIsMinor&&input.guardianConfirmed,
 });
 if(projectError)return NextResponse.json({error:"Could not create your project request."},{status:500});

 const {error:serviceError}=await admin.from("project_services").insert({
  project_id:projectId,service_id:service.id,package_id:pkg.id,
  service_name_snapshot:service.name,package_name_snapshot:pkg.name,
  quoted_price_ngn:Number(pkg.price_ngn),quantity:1,details:{client_notes:input.notes,price_is_starting_price:pkg.is_starting_price},
 });
 if(serviceError){await admin.from("projects").delete().eq("id",projectId);return NextResponse.json({error:"Could not save the selected package."},{status:500});}

 const {data:segment,error:segmentError}=await admin.from("event_segments").insert({
  project_id:projectId,label:service.name,starts_at:start.toISOString(),ends_at:provisionalEnd.toISOString(),
  duration_pending:true,timezone:"Africa/Lagos",location_text:input.location,client_notes:input.notes,
 }).select("id").single();
 if(segmentError||!segment){await admin.from("projects").delete().eq("id",projectId);return NextResponse.json({error:"Could not save the requested event time."},{status:500});}

 const {data:booking,error:bookingError}=await admin.from("booking_requests").insert({
  project_id:projectId,status:"pending_request",response_due_at:new Date(Date.now()+48*60*60*1000).toISOString(),
  deposit_required_ngn:0,
 }).select("id").single();
 if(bookingError||!booking){await admin.from("projects").delete().eq("id",projectId);return NextResponse.json({error:"Could not register your booking request."},{status:500});}

 await admin.from("booking_events").insert({booking_request_id:booking.id,from_status:null,to_status:"pending_request",actor_id:user.id,reason:"Client submitted a guest booking request for management review."});
 const message="Your request "+projectRef+" has been received. GTECH will confirm the final quote, event duration and resource availability before issuing an invoice. No date is reserved and no payment is requested yet.";
 await admin.from("notification_outbox").insert([
  {recipient_email:input.email.toLowerCase(),recipient_user_id:user.id,template_key:"booking_request_received",payload:{title:"GTECH received your booking request",message}},
  ...(process.env.GTECH_ADMIN_EMAIL?[{recipient_email:process.env.GTECH_ADMIN_EMAIL,template_key:"booking_request_admin",payload:{title:"New booking request",message:input.fullName+" requested "+service.name+" on "+start.toISOString()+". Location: "+input.location+". Project "+projectRef+"."}}]:[]),
 ]);
 return NextResponse.json({status:"pending_quote",projectId,projectRef,bookingRequestId:booking.id,message},{status:202});
}
