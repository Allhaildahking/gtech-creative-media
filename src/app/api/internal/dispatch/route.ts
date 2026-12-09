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
 return NextResponse.json({expiredHolds:expired??0,claimed:(jobs??[]).length,sent,failed});
}
