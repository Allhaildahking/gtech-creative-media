import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {createAdminClient} from "@/lib/supabase/admin";
import {randomUUID} from "node:crypto";
export async function POST(_request:Request,{params}:{params:Promise<{id:string}>}){
 const session=await createClient();const {data:{user}}=await session.auth.getUser();if(!user)return NextResponse.json({error:"Sign in first."},{status:401});
 const {id}=await params;
 const {data:quote}=await session.from("project_quotes").select("id,project_id,quote_number,status,currency,subtotal_ngn,discount_ngn,tax_ngn,total_ngn,deposit_percent,expires_at,terms_snapshot,lines_snapshot").eq("id",id).maybeSingle();
 if(!quote||quote.status!=="sent")return NextResponse.json({error:"This quote is no longer available for acceptance."},{status:404});
 if(quote.expires_at&&new Date(quote.expires_at)<=new Date())return NextResponse.json({error:"This quote has expired. Ask GTECH for an updated quote."},{status:409});
 const {data:project}=await session.from("projects").select("id,project_ref,client_email").eq("id",quote.project_id).eq("client_id",user.id).maybeSingle();
 if(!project)return NextResponse.json({error:"Quote not found."},{status:404});
 const admin=createAdminClient();
 const invoiceId=randomUUID();const total=Number(quote.total_ngn);const deposit=Math.round(total*Number(quote.deposit_percent)/100);
 const {error:invoiceError}=await admin.from("invoices").insert({
  id:invoiceId,project_id:project.id,quote_id:quote.id,
  invoice_number:"INV-"+randomUUID().slice(0,8).toUpperCase(),status:"issued",currency:"NGN",
  subtotal_ngn:quote.subtotal_ngn,discount_ngn:quote.discount_ngn,tax_ngn:quote.tax_ngn,total_ngn:total,
  deposit_required_ngn:deposit,lines_snapshot:quote.lines_snapshot,
  business_details_snapshot:{business_name:"GTECH Creative Media",currency:"NGN"},
  issued_at:new Date().toISOString(),
 });
 if(invoiceError)return NextResponse.json({error:"Could not issue your invoice."},{status:500});

 const {data:hold,error:holdError}=await admin.rpc("create_booking_hold_auto",{
  p_client_id:user.id,p_project_id:project.id,p_invoice_id:invoiceId,p_deposit_required_ngn:deposit,
 });
 if(holdError){
  await admin.from("invoices").delete().eq("id",invoiceId);
  return NextResponse.json({error:"Your quote is valid, but the requested time/resources need another availability check. GTECH has been notified; no payment is due yet."},{status:409});
 }
 const booking=Array.isArray(hold)?hold[0]:hold;
 await admin.from("project_quotes").update({status:"accepted",accepted_at:new Date().toISOString()}).eq("id",quote.id);
 await admin.from("projects").update({status:"quoted"}).eq("id",project.id);
 await admin.from("notification_outbox").insert([
  {recipient_email:project.client_email??user.email??null,recipient_user_id:user.id,template_key:"quote_accepted",payload:{title:"Your GTECH quote is accepted",message:"Invoice "+invoiceId+" is ready. Your requested resources are held for 15 minutes; submit the 60% deposit proof before the hold expires."}},
  ...(process.env.GTECH_ADMIN_EMAIL?[{recipient_email:process.env.GTECH_ADMIN_EMAIL,template_key:"quote_accepted_admin",payload:{title:"Client accepted a quote",message:"Project "+project.project_ref+" accepted quote "+quote.quote_number+". Verify the deposit and approve the booking."}}]:[]),
 ]);
 return NextResponse.json({ok:true,invoiceId,bookingRequestId:booking?.booking_request_id,expiresAt:booking?.hold_expires_at,depositRequiredNgn:deposit,message:"Quote accepted. Your requested resources are held for 15 minutes. The booking is not confirmed until the deposit is verified and GTECH approves it."});
}
