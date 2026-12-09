import { NextResponse } from "next/server";
import { z } from "zod";
import { getManagementContext } from "@/lib/auth/management";
import { createAdminClient } from "@/lib/supabase/admin";
const schema=z.object({status:z.enum(["succeeded","failed"])}).strict();
export async function PATCH(request:Request,{params}:{params:Promise<{id:string}>}){
 const context=await getManagementContext();if(!context)return NextResponse.json({error:"Management access required."},{status:403});
 const {id}=await params;if(!/^[0-9a-f-]{36}$/i.test(id))return NextResponse.json({error:"Invalid payment."},{status:400});
 let body:unknown;try{body=await request.json()}catch{return NextResponse.json({error:"Invalid request."},{status:400})}
 const parsed=schema.safeParse(body);if(!parsed.success)return NextResponse.json({error:"Invalid verification status."},{status:400});
 const admin=createAdminClient();
 const {data:payment}=await admin.from("payment_transactions").select("id,project_id,invoice_id,amount_ngn,status").eq("id",id).maybeSingle();
 if(!payment||payment.status!=="pending"||!payment.invoice_id)return NextResponse.json({error:"Only pending invoice payments can be verified."},{status:409});
 if(parsed.data.status==="failed"){
   await admin.from("payment_transactions").update({status:"failed",verified_by:context.user.id,verified_at:new Date().toISOString()}).eq("id",id);
 }else{
   const {data:allocations}=await admin.from("payment_allocations").select("amount_ngn,payment_transactions!inner(status)").eq("invoice_id",payment.invoice_id).eq("payment_transactions.status","succeeded");
   const paid=(allocations??[]).reduce((sum,row)=>sum+Number(row.amount_ngn),0);
   const {data:invoice}=await admin.from("invoices").select("total_ngn").eq("id",payment.invoice_id).single();
   if(!invoice||paid+Number(payment.amount_ngn)>Number(invoice.total_ngn)+0.001)return NextResponse.json({error:"Invoice balance changed. Finance must reconcile this transfer manually."},{status:409});
   const {error:updateError}=await admin.from("payment_transactions").update({status:"succeeded",verified_by:context.user.id,verified_at:new Date().toISOString(),received_at:new Date().toISOString()}).eq("id",id);
   if(updateError)return NextResponse.json({error:"Could not verify payment."},{status:500});
   const {error:allocationError}=await admin.from("payment_allocations").insert({payment_id:id,invoice_id:payment.invoice_id,amount_ngn:payment.amount_ngn});
   if(allocationError)return NextResponse.json({error:"Payment verified but allocation failed. Finance review required."},{status:409});
   await admin.from("invoices").update({status:paid+Number(payment.amount_ngn)>=Number(invoice.total_ngn)?"paid":"part_paid"}).eq("id",payment.invoice_id);
   const {data:bookings}=await admin.from("booking_requests").select("id,deposit_required_ngn,status").eq("invoice_id",payment.invoice_id).in("status",["slot_held","deposit_pending"]);
   const {data:rows}=await admin.from("payment_allocations").select("amount_ngn,payment_transactions!inner(status)").eq("invoice_id",payment.invoice_id).eq("payment_transactions.status","succeeded");
   const totalPaid=(rows??[]).reduce((sum,row)=>sum+Number(row.amount_ngn),0);
   for(const booking of bookings??[])if(totalPaid>=Number(booking.deposit_required_ngn)){
     await admin.from("booking_requests").update({status:"deposit_verified_pending_approval"}).eq("id",booking.id);
     await admin.from("booking_events").insert({booking_request_id:booking.id,from_status:booking.status,to_status:"deposit_verified_pending_approval",actor_id:context.user.id,reason:"Bank transfer verified by management."});
   }
 }
 await admin.from("audit_log").insert({actor_id:context.user.id,action:"payment.verified",entity_type:"payment",entity_id:id,after_data:{status:parsed.data.status}});
 return NextResponse.json({ok:true});
}
