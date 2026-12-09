import {NextResponse} from "next/server";
import {Resend} from "resend";
import {createAdminClient} from "@/lib/supabase/admin";

export const dynamic="force-dynamic";
function escapeHtml(value:unknown){
 const entities:Record<string,string>={"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"};
 return String(value??"").replace(/[&<>"']/g,char=>entities[char]??char);
}
function emailContent(template:string,payload:Record<string,unknown>){
 const title=String(payload.title??"An update from GTECH Creative Media");
 const message=String(payload.message??"There's an update to your GTECH project.");
 const subject=template==="booking_confirmed"?"Your GTECH booking is confirmed":template==="payment_received"?"GTECH payment update":template==="enquiry_received"?"GTECH has received your enquiry":title;
 const html="<div style='font-family:Arial,sans-serif;max-width:600px;margin:auto;background:#101114;color:#f4f1e9;padding:32px;border-radius:16px'><p style='color:#c9a45c;letter-spacing:3px;font-size:12px'>GTECH CREATIVE MEDIA</p><h1 style='font-size:26px'>"+escapeHtml(title)+"</h1><p style='line-height:1.7;color:#c5c2bb'>"+escapeHtml(message)+"</p><p style='color:#c9a45c;margin-top:30px'>Stories, made timeless.</p></div>";
 const text=title+"\n\n"+message+"\n\nGTECH Creative Media";
 return {subject,html,text};
}

export async function POST(request:Request){
 const secret=process.env.CRON_SECRET;
 if(!secret||request.headers.get("authorization")!=="Bearer "+secret)
  return NextResponse.json({error:"Unauthorized."},{status:401});
 const admin=createAdminClient();
 const {data:expired,error:expiryError}=await admin.rpc("expire_booking_holds",{p_batch_size:250});
 if(expiryError)return NextResponse.json({error:"Could not expire booking holds."},{status:500});
 const {data:waitlist}=await admin.from("booking_waitlist").select("id,project_id,check_count").eq("status","pending").order("created_at",{ascending:true}).limit(100);
 let waitlistNotified=0;
 for(const entry of waitlist??[]){
  const {data:project}=await admin.from("projects").select("client_id,client_email,project_ref").eq("id",entry.project_id).maybeSingle();
  if(!project?.client_id||!project.client_email){
   await admin.from("booking_waitlist").update({last_checked_at:new Date().toISOString(),check_count:Number(entry.check_count??0)+1}).eq("id",entry.id);
   continue;
  }
  const {data:availability,error:availabilityError}=await admin.rpc("preview_booking_availability",{p_client_id:project.client_id,p_project_id:entry.project_id});
  if(availabilityError||!availability?.available){
   await admin.from("booking_waitlist").update({last_checked_at:new Date().toISOString(),check_count:Number(entry.check_count??0)+1}).eq("id",entry.id);
   continue;
  }
  const {data:marked,error:markError}=await admin.from("booking_waitlist").update({status:"notified",notified_at:new Date().toISOString(),last_checked_at:new Date().toISOString(),check_count:Number(entry.check_count??0)+1}).eq("id",entry.id).eq("status","pending").select("id").maybeSingle();
  if(markError||!marked)continue;
  const message="Resources have opened for your preferred dates on project "+project.project_ref+". This is a notification only; no slot is reserved. Contact GTECH to confirm the quote and request a new 15-minute hold.";
  const {error:outboxError}=await admin.from("notification_outbox").insert([
   {recipient_email:project.client_email,recipient_user_id:project.client_id,template_key:"waitlist_availability",payload:{title:"Availability update from GTECH",message}},
   ...(process.env.GTECH_ADMIN_EMAIL?[{recipient_email:process.env.GTECH_ADMIN_EMAIL,template_key:"waitlist_admin",payload:{title:"A waitlist request can be reviewed",message:"Project "+project.project_ref+" now appears to have resource availability. Please review and contact the client."}}]:[]),
  ]);
  if(outboxError)await admin.from("booking_waitlist").update({status:"pending",notified_at:null}).eq("id",entry.id);
  else waitlistNotified++;
 }
 const {data:jobs,error:claimError}=await admin.rpc("claim_notification_outbox",{p_limit:50});
 if(claimError)return NextResponse.json({error:"Could not claim notification jobs."},{status:500});
 const apiKey=process.env.RESEND_API_KEY;const from=process.env.RESEND_FROM_EMAIL;
 if(!apiKey||!from)return NextResponse.json({expiredHolds:expired??0,claimed:0,warning:"Email provider is not configured."},{status:503});
 const resend=new Resend(apiKey);let sent=0;let failed=0;
 for(const job of jobs??[]){
  if(job.channel!=="email"||!job.recipient_email){
   await admin.rpc("finish_notification_outbox",{p_id:job.id,p_status:"failed",p_error:"Unsupported channel or missing recipient.",p_retry_at:new Date(Date.now()+60*60*1000).toISOString()});failed++;continue;
  }
  try{
   const content=emailContent(job.template_key,job.payload??{});
   const {error}=await resend.emails.send({from,to:job.recipient_email,subject:content.subject,html:content.html,text:content.text});
   if(error)throw new Error(error.message);
   await admin.rpc("finish_notification_outbox",{p_id:job.id,p_status:"sent"});
   sent++;
  }catch(error){
   const attempts=Number(job.attempts??1);const terminal=attempts>=6;
   const delay=Math.min(12*60,Math.pow(2,attempts)*5);
   await admin.rpc("finish_notification_outbox",{
    p_id:job.id,p_status:terminal?"cancelled":"failed",
    p_error:error instanceof Error?error.message:"Email delivery failed.",
    p_retry_at:new Date(Date.now()+delay*60*1000).toISOString(),
   });
   failed++;
  }
 }
 return NextResponse.json({expiredHolds:expired??0,waitlistNotified,claimed:(jobs??[]).length,sent,failed});
}
