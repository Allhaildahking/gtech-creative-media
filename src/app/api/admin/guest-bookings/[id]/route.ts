import {randomUUID} from "node:crypto";
import {NextResponse} from "next/server";
import {z} from "zod";
import {getNeonAdminContext} from "@/lib/auth/neon-context";
import {withTransaction} from "@/lib/db/pool";

const statusSchema=z.object({status:z.enum(["contacted","closed","spam"])}).strict();
type GuestLine={serviceId:string;packageId:string;serviceName:string;packageName:string;unitPriceNgn:number;quantity:number};
type GuestDay={startsAt:string;endsAt:string;location:string};

export async function PATCH(request:Request,{params}:{params:Promise<{id:string}>}){
 const context=await getNeonAdminContext();if(!context)return NextResponse.json({error:"Director/manager access required."},{status:403});
 const {id}=await params;if(!/^[0-9a-f-]{36}$/i.test(id))return NextResponse.json({error:"Invalid guest request."},{status:400});
 let body:unknown;try{body=await request.json();}catch{return NextResponse.json({error:"Invalid update."},{status:400});}
 const parsed=statusSchema.safeParse(body);if(!parsed.success)return NextResponse.json({error:"Invalid request status."},{status:400});
 try{
  await withTransaction(async client=>{
   const before=await client.query("select status from public.guest_booking_requests where id=$1 for update",[id]);
   if(!before.rows[0])throw new Error("NOT_FOUND");
   await client.query("update public.guest_booking_requests set status=$1 where id=$2",[parsed.data.status,id]);
   await client.query("insert into public.audit_log (actor_id,action,entity_type,entity_id,before_data,after_data) values ($1,'guest_booking.status_changed','guest_booking_request',$2,$3::jsonb,$4::jsonb)",[context.user.id,id,JSON.stringify(before.rows[0]),JSON.stringify(parsed.data)]);
  });
  return NextResponse.json({ok:true});
 }catch(error){if(error instanceof Error&&error.message==="NOT_FOUND")return NextResponse.json({error:"Guest request not found."},{status:404});return NextResponse.json({error:"Could not update guest request."},{status:500});}
}

export async function POST(_request:Request,{params}:{params:Promise<{id:string}>}){
 const context=await getNeonAdminContext();if(!context)return NextResponse.json({error:"Director/manager access required."},{status:403});
 const {id}=await params;if(!/^[0-9a-f-]{36}$/i.test(id))return NextResponse.json({error:"Invalid guest request."},{status:400});
 try{
  const converted=await withTransaction(async client=>{
   const result=await client.query<{
    reference:string;full_name:string;email:string;phone:string;service_lines:GuestLine[];event_days:GuestDay[];
    notes:string;subject_is_minor:boolean;guardian_name:string|null;guardian_relationship:string|null;guardian_confirmed:boolean;status:string;
   }>("select reference,full_name,email,phone,service_lines,event_days,notes,subject_is_minor,guardian_name,guardian_relationship,guardian_confirmed,status from public.guest_booking_requests where id=$1 for update",[id]);
   const guest=result.rows[0];if(!guest)throw new Error("NOT_FOUND");
   if(["converted","closed","spam"].includes(guest.status))throw new Error("NOT_CONVERTIBLE");
   const authUser=await client.query<{id:string}>('select id from neon_auth."user" where lower(email)=lower($1) and "emailVerified"=true limit 1',[guest.email]);
   const userId=authUser.rows[0]?.id;if(!userId)throw new Error("EMAIL_NOT_VERIFIED");

   const projectId=randomUUID();const bookingId=randomUUID();const projectRef="GTECH-"+randomUUID().slice(0,8).toUpperCase();
   const lines=Array.isArray(guest.service_lines)?guest.service_lines:[];
   const days=Array.isArray(guest.event_days)?guest.event_days:[];
   if(!lines.length||!days.length)throw new Error("INVALID_SNAPSHOT");
   const serviceNames=[...new Set(lines.map(line=>line.serviceName))];
   const title=(serviceNames.join(" + ")+" · "+new Date(days[0].startsAt).toLocaleDateString("en-NG",{timeZone:"Africa/Lagos"})).slice(0,180);
   await client.query("update public.profiles set full_name=$1,phone=$2 where id=$3",[guest.full_name,guest.phone,userId]);
   await client.query(
    `insert into public.projects (id,project_ref,client_id,title,status,client_email,client_phone,client_notes,subject_is_minor,guardian_name,guardian_relationship,guardian_confirmed)
     values ($1,$2,$3,$4,'enquiry',$5,$6,$7,$8,$9,$10,$11)`,
    [projectId,projectRef,userId,title,guest.email,guest.phone,guest.notes,guest.subject_is_minor,guest.guardian_name,guest.guardian_relationship,guest.guardian_confirmed]
   );
   for(const line of lines){
    await client.query(
     `insert into public.project_services (project_id,service_id,package_id,service_name_snapshot,package_name_snapshot,quoted_price_ngn,quantity,details)
      values ($1,$2,$3,$4,$5,$6,$7,$8::jsonb)`,
     [projectId,line.serviceId,line.packageId,line.serviceName,line.packageName,line.unitPriceNgn,line.quantity,JSON.stringify({guest_request_reference:guest.reference})]
    );
   }
   for(const [index,day] of days.entries()){
    await client.query(
     `insert into public.event_segments (project_id,label,starts_at,ends_at,duration_pending,timezone,location_text,client_notes)
      values ($1,$2,$3,$4,true,'Africa/Lagos',$5,$6)`,
     [projectId,"Event day "+(index+1),new Date(day.startsAt),new Date(day.endsAt),day.location,guest.notes]
    );
   }
   await client.query("insert into public.booking_requests (id,project_id,status,response_due_at,deposit_required_ngn) values ($1,$2,'pending_request',$3,0)",[bookingId,projectId,new Date(Date.now()+48*60*60*1000)]);
   await client.query("insert into public.booking_events (booking_request_id,from_status,to_status,actor_id,reason) values ($1,null,'pending_request',$2,$3)",[bookingId,context.user.id,"Guest request "+guest.reference+" converted after verified account match."]);
   const availability=await client.query<{result:{available?:boolean}}>("select public.preview_booking_availability($1,$2) as result",[userId,projectId]);
   if(availability.rows[0]?.result?.available!==true)await client.query("insert into public.booking_waitlist (booking_request_id,project_id) values ($1,$2)",[bookingId,projectId]);
   await client.query("update public.guest_booking_requests set status='converted',converted_project_id=$1 where id=$2",[projectId,id]);
   const notice={title:"Your GTECH booking request is now in your client space",message:`Request ${guest.reference} is now project ${projectRef}. Sign in to view the project and follow the quote and booking process. No date is reserved and no payment is due yet.`};
   await client.query("insert into public.notification_outbox (recipient_email,recipient_user_id,template_key,payload) values ($1,$2,'guest_booking_converted',$3::jsonb)",[guest.email,userId,JSON.stringify(notice)]);
   await client.query("insert into public.audit_log (actor_id,action,entity_type,entity_id,after_data) values ($1,'guest_booking.converted','guest_booking_request',$2,$3::jsonb)",[context.user.id,id,JSON.stringify({project_id:projectId,project_ref:projectRef,client_id:userId})]);
   return {projectId,projectRef,bookingId};
  });
  return NextResponse.json({ok:true,...converted});
 }catch(error){
  if(error instanceof Error&&error.message==="NOT_FOUND")return NextResponse.json({error:"Guest request not found."},{status:404});
  if(error instanceof Error&&error.message==="NOT_CONVERTIBLE")return NextResponse.json({error:"This guest request is already converted or closed."},{status:409});
  if(error instanceof Error&&error.message==="EMAIL_NOT_VERIFIED")return NextResponse.json({error:"Ask the guest to create and verify a GTECH account with this email before converting the request."},{status:409});
  return NextResponse.json({error:"Could not convert guest request. Check the service catalogue and schedule."},{status:409});
 }
}
