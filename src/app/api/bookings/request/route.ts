import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const schema=z.object({
  fullName:z.string().trim().min(2).max(100),
  email:z.string().trim().email().max(254),
  phone:z.string().trim().min(7).max(24),
  serviceId:z.string().uuid(),
  packageId:z.string().uuid(),
  startsAt:z.string().datetime({offset:true}),
  location:z.string().trim().min(3).max(300),
  notes:z.string().trim().max(3000).default(""),
}).strict();

export async function POST(request:Request){
  const session=await createClient();
  const {data:{user}}=await session.auth.getUser();
  if(!user)return NextResponse.json({error:"Start a guest session or sign in before booking."},{status:401});

  let body:unknown;
  try{body=await request.json();}catch{return NextResponse.json({error:"Invalid booking details."},{status:400});}
  const parsed=schema.safeParse(body);
  if(!parsed.success)return NextResponse.json({error:"Check the contact details, service, date and location."},{status:400});
  const input=parsed.data;
  const start=new Date(input.startsAt);
  if(!Number.isFinite(start.getTime())||start.getTime()<Date.now()+10*60*1000)
    return NextResponse.json({error:"Choose a future start time with at least ten minutes' notice."},{status:400});

  const admin=createAdminClient();
  const [{data:service},{data:pkg}] = await Promise.all([
    admin.from("services").select("id,name,default_duration_minutes,duration_is_configured,is_published").eq("id",input.serviceId).maybeSingle(),
    admin.from("service_packages").select("id,service_id,name,price_ngn,is_active,duration_minutes,is_starting_price").eq("id",input.packageId).maybeSingle(),
  ]);
  if(!service?.is_published||!pkg?.is_active||pkg.service_id!==service.id)
    return NextResponse.json({error:"That service package is no longer available."},{status:409});

  if(pkg.is_starting_price || (!service.duration_is_configured && !pkg.duration_minutes)){
    const reference="ENQ-"+randomUUID().slice(0,8).toUpperCase();
    await admin.from("enquiries").insert({
      reference,full_name:input.fullName,email:input.email.toLowerCase(),phone:input.phone,
      service_interest:service.name+" — "+pkg.name,
      message:(pkg.is_starting_price?"Package is a starting price and requires a final quote. ":"Service duration needs management configuration. ")+"Requested date: "+start.toISOString()+". Location: "+input.location+". "+input.notes,
      preferred_date:start.toISOString().slice(0,10),source:"duration_review",
    });
    await admin.from("notification_outbox").insert([
      {recipient_email:input.email.toLowerCase(),template_key:"booking_manual_review",payload:{title:"GTECH is reviewing your request",message:"Your request reference is "+reference+". The team will confirm the final quote, coverage duration and availability before asking for payment."}},
      ...(process.env.GTECH_ADMIN_EMAIL?[{recipient_email:process.env.GTECH_ADMIN_EMAIL,template_key:"booking_manual_review_admin",payload:{title:"Booking needs manual review",message:input.fullName+" requested "+service.name+" on "+start.toISOString()+". Reference: "+reference+"."}}]:[]),
    ]);
    return NextResponse.json({status:"manual_review",reference,message:"Your request has been sent to GTECH for a final quote and availability review. No date is reserved and no payment is requested yet."},{status:202});
  }

  await admin.from("profiles").update({full_name:input.fullName,phone:input.phone}).eq("id",user.id);
  const projectId=randomUUID();
  const projectRef="GTECH-"+randomUUID().slice(0,8).toUpperCase();
  const invoiceId=randomUUID();
  const price=Number(pkg.price_ngn);
  const deposit=Math.round(price*0.6);
  const duration=pkg.duration_minutes??service.default_duration_minutes;
  const end=new Date(start.getTime()+duration*60000);
  const title=service.name+" · "+start.toLocaleDateString("en-NG",{timeZone:"Africa/Lagos"});
  const {error:projectError}=await admin.from("projects").insert({
    id:projectId,project_ref:projectRef,client_id:user.id,title,status:"quoted",
    client_email:input.email.toLowerCase(),client_phone:input.phone,
    client_notes:input.notes,
  });
  if(projectError)return NextResponse.json({error:"Could not create your project request."},{status:500});

  const {error:serviceError}=await admin.from("project_services").insert({
    project_id:projectId,service_id:service.id,package_id:pkg.id,
    service_name_snapshot:service.name,package_name_snapshot:pkg.name,
    quoted_price_ngn:price,quantity:1,details:{client_notes:input.notes},
  });
  if(serviceError){await admin.from("projects").delete().eq("id",projectId);return NextResponse.json({error:"Could not save the selected package."},{status:500});}

  const {error:segmentError}=await admin.from("event_segments").insert({
    project_id:projectId,label:service.name,starts_at:start.toISOString(),ends_at:end.toISOString(),
    timezone:"Africa/Lagos",location_text:input.location,client_notes:input.notes,
  });
  if(segmentError){await admin.from("projects").delete().eq("id",projectId);return NextResponse.json({error:"Could not save the event schedule."},{status:500});}

  const {error:invoiceError}=await admin.from("invoices").insert({
    id:invoiceId,project_id:projectId,invoice_number:"INV-"+randomUUID().slice(0,8).toUpperCase(),
    status:"issued",currency:"NGN",subtotal_ngn:price,discount_ngn:0,tax_ngn:0,total_ngn:price,
    deposit_required_ngn:deposit,lines_snapshot:[{service:service.name,package:pkg.name,quantity:1,unit_price_ngn:price,total_ngn:price}],
    business_details_snapshot:{business_name:"GTECH Creative Media",currency:"NGN"},
    issued_at:new Date().toISOString(),
  });
  if(invoiceError){await admin.from("projects").delete().eq("id",projectId);return NextResponse.json({error:"Could not issue the booking invoice."},{status:500});}

  const {data:hold,error:holdError}=await admin.rpc("create_booking_hold_auto",{
    p_client_id:user.id,p_project_id:projectId,p_invoice_id:invoiceId,p_deposit_required_ngn:deposit,
  });
  if(holdError){
    const reference="ENQ-"+randomUUID().slice(0,8).toUpperCase();
    await admin.from("enquiries").insert({
      reference,full_name:input.fullName,email:input.email.toLowerCase(),phone:input.phone,
      service_interest:service.name+" — "+pkg.name,
      message:"Requested date: "+start.toISOString()+". Location: "+input.location+". "+input.notes,
      preferred_date:start.toISOString().slice(0,10),source:"booking_fallback",
    });
    await admin.from("notification_outbox").insert([
      {recipient_email:input.email.toLowerCase(),template_key:"booking_manual_review",payload:{title:"GTECH is checking your requested date",message:"Your request reference is "+reference+". No payment was taken and the date is not reserved."}},
      ...(process.env.GTECH_ADMIN_EMAIL?[{recipient_email:process.env.GTECH_ADMIN_EMAIL,template_key:"booking_manual_review_admin",payload:{title:"Booking needs manual availability review",message:input.fullName+" requested "+service.name+" on "+start.toISOString()+". Reference: "+reference+"."}}]:[]),
    ]);
    await admin.from("invoices").delete().eq("id",invoiceId);
    await admin.from("projects").delete().eq("id",projectId);
    return NextResponse.json({
      status:"manual_review",reference,
      message:"Your date request has been sent to GTECH for a manual availability check. No payment has been requested and no date is reserved yet.",
    },{status:202});
  }

  const booking=Array.isArray(hold)?hold[0]:hold;
  await admin.from("notification_outbox").insert([
    {recipient_email:input.email.toLowerCase(),template_key:"booking_hold_created",payload:{title:"Your GTECH booking hold is active",message:"Project "+projectRef+". Submit the 60% deposit proof before "+new Date(booking?.hold_expires_at).toLocaleString("en-NG",{timeZone:"Africa/Lagos"})+". This is not yet a confirmed booking."}},
    ...(process.env.GTECH_ADMIN_EMAIL?[{recipient_email:process.env.GTECH_ADMIN_EMAIL,template_key:"booking_hold_admin",payload:{title:"New booking hold",message:input.fullName+" · "+service.name+" · "+projectRef+". Review and approve after deposit verification."}}]:[]),
  ]);
  return NextResponse.json({
    status:"slot_held",projectId,projectRef,invoiceId,bookingRequestId:booking?.booking_request_id,
    expiresAt:booking?.hold_expires_at,depositRequiredNgn:deposit,totalNgn:price,
    message:"Your selected resources are held for 15 minutes. Submit your transfer proof before the hold expires. The booking is not confirmed until GTECH verifies the deposit and approves it.",
  },{status:201});
}
