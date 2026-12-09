import { NextResponse } from "next/server";
import { z } from "zod";
import { getManagementContext } from "@/lib/auth/management";
import { createAdminClient } from "@/lib/supabase/admin";
const schema=z.object({invoiceId:z.string().uuid(),amountNgn:z.number().finite().positive().max(100000000),provider:z.enum(["bank_transfer","cash"]),providerReference:z.string().trim().max(120).nullable().optional()}).strict();

export async function POST(request:Request){
 const context=await getManagementContext();if(!context)return NextResponse.json({error:"Management access required."},{status:403});
 let body:unknown;try{body=await request.json()}catch{return NextResponse.json({error:"Invalid request."},{status:400})}
 const parsed=schema.safeParse(body);if(!parsed.success)return NextResponse.json({error:"Enter a valid invoice, amount and payment method."},{status:400});
 const admin=createAdminClient();
 const {data:invoice}=await admin.from("invoices").select("id,project_id,total_ngn,status").eq("id",parsed.data.invoiceId).maybeSingle();
 if(!invoice||["void","draft"].includes(invoice.status))return NextResponse.json({error:"Invoice is unavailable for payment."},{status:404});
 const {data:allocations}=await admin.from("payment_allocations").select("amount_ngn,payment_transactions!inner(status)").eq("invoice_id",invoice.id).eq("payment_transactions.status","succeeded");
 const paid=(allocations??[]).reduce((sum,row)=>sum+Number(row.amount_ngn),0);
 const remaining=Number(invoice.total_ngn)-paid;
 if(parsed.data.amountNgn>remaining+0.001)return NextResponse.json({error:"Payment exceeds the remaining invoice balance."},{status:409});
 const verified=true;
 const {data:payment,error}=await admin.from("payment_transactions").insert({
   project_id:invoice.project_id,invoice_id:invoice.id,provider:parsed.data.provider,
   amount_ngn:parsed.data.amountNgn,provider_reference:parsed.data.providerReference||null,status:"succeeded",is_manual:true,
   verified_by:verified?context.user.id:null,verified_at:verified?new Date().toISOString():null,
   received_at:verified?new Date().toISOString():null,
 }).select("id").single();
 if(error||!payment)return NextResponse.json({error:"Could not record payment."},{status:500});
 if(verified){
   const {error:allocationError}=await admin.from("payment_allocations").insert({payment_id:payment.id,invoice_id:invoice.id,amount_ngn:parsed.data.amountNgn});
   if(allocationError){await admin.from("payment_transactions").update({status:"failed"}).eq("id",payment.id);return NextResponse.json({error:"Payment was recorded but could not be allocated. Finance review is required."},{status:409});}
   await admin.from("invoices").update({status:paid+parsed.data.amountNgn>=Number(invoice.total_ngn)?"paid":"part_paid"}).eq("id",invoice.id);
   await updateDepositState(admin,invoice.id,context.user.id);
 }
 await admin.from("audit_log").insert({actor_id:context.user.id,action:"payment.manual_recorded",entity_type:"payment",entity_id:payment.id,after_data:{invoice_id:invoice.id,amount_ngn:parsed.data.amountNgn,provider:parsed.data.provider,status:verified?"succeeded":"pending"}});
 return NextResponse.json({ok:true,paymentId:payment.id,status:"succeeded"});
}

async function updateDepositState(admin:ReturnType<typeof createAdminClient>,invoiceId:string,actorId:string){
 const {data:bookings}=await admin.from("booking_requests").select("id,deposit_required_ngn,status").eq("invoice_id",invoiceId).in("status",["slot_held","deposit_pending"]);
 for(const booking of bookings??[]){
   const {data:rows}=await admin.from("payment_allocations").select("amount_ngn,payment_transactions!inner(status)").eq("invoice_id",invoiceId).eq("payment_transactions.status","succeeded");
   const paid=(rows??[]).reduce((sum,row)=>sum+Number(row.amount_ngn),0);
   if(paid>=Number(booking.deposit_required_ngn)){
     await admin.from("booking_requests").update({status:"deposit_verified_pending_approval"}).eq("id",booking.id);
     await admin.from("booking_events").insert({booking_request_id:booking.id,from_status:booking.status,to_status:"deposit_verified_pending_approval",actor_id:actorId,reason:"Verified payment allocation reached the required deposit."});
   }else if(booking.status==="slot_held"){
     await admin.from("booking_requests").update({status:"deposit_pending"}).eq("id",booking.id);
   }
 }
}
