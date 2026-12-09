import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const allowedTypes=["image/jpeg","image/png","application/pdf"];
function matchesFileSignature(type:string,bytes:Uint8Array){
 if(type==="image/jpeg")return bytes.length>=3&&bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff;
 if(type==="image/png")return bytes.length>=8&&bytes[0]===0x89&&bytes[1]===0x50&&bytes[2]===0x4e&&bytes[3]===0x47&&bytes[4]===0x0d&&bytes[5]===0x0a&&bytes[6]===0x1a&&bytes[7]===0x0a;
 if(type==="application/pdf")return bytes.length>=5&&String.fromCharCode(...bytes.slice(0,5))==="%PDF-";
 return false;
}
export async function POST(request:Request){
 const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();
 if(!user)return NextResponse.json({error:"Sign in to submit transfer evidence."},{status:401});
 let form:FormData;try{form=await request.formData()}catch{return NextResponse.json({error:"Invalid upload."},{status:400})}
 const invoiceId=String(form.get("invoiceId")||"");const amount=Number(form.get("amountNgn"));const file=form.get("proof");
 if(!/^[0-9a-f-]{36}$/i.test(invoiceId)||!Number.isFinite(amount)||amount<=0||!(file instanceof File))
   return NextResponse.json({error:"Invoice, amount and proof file are required."},{status:400});
 if(file.size>15*1024*1024||!allowedTypes.includes(file.type))
   return NextResponse.json({error:"Proof must be a JPG, PNG or PDF no larger than 15 MB."},{status:400});
 const fileBytes=new Uint8Array(await file.arrayBuffer());
 if(!matchesFileSignature(file.type,fileBytes))return NextResponse.json({error:"The file content does not match its declared JPG, PNG or PDF type."},{status:400});
 const {data:invoice}=await supabase.from("invoices").select("id,project_id,total_ngn,status").eq("id",invoiceId).maybeSingle();
 if(!invoice||["void","draft"].includes(invoice.status))return NextResponse.json({error:"Invoice not found."},{status:404});
 const {data:allocations}=await supabase.from("payment_allocations").select("amount_ngn,payment_transactions!inner(status)").eq("invoice_id",invoiceId).eq("payment_transactions.status","succeeded");
 const paid=(allocations??[]).reduce((sum,row)=>sum+Number(row.amount_ngn),0);
 if(amount>Number(invoice.total_ngn)-paid+0.001)return NextResponse.json({error:"Amount exceeds the remaining invoice balance."},{status:409});
 const admin=createAdminClient();const objectKey=user.id+"/"+randomUUID()+"-"+file.name.replace(/[^a-zA-Z0-9._-]/g,"_");
 const {error:uploadError}=await admin.storage.from("payment-proofs").upload(objectKey,fileBytes,{contentType:file.type,upsert:false});
 if(uploadError)return NextResponse.json({error:"Could not securely upload your proof. Please retry."},{status:503});
 const {data:payment,error}=await admin.from("payment_transactions").insert({
   project_id:invoice.project_id,invoice_id:invoiceId,provider:"bank_transfer",amount_ngn:amount,
   status:"pending",is_manual:true,proof_object_key:objectKey,
 }).select("id").single();
 if(error||!payment){await admin.storage.from("payment-proofs").remove([objectKey]);return NextResponse.json({error:"Could not register your payment evidence."},{status:500});}
 const {data:projectContact}=await admin.from("projects").select("client_email").eq("id",invoice.project_id).maybeSingle();
 await admin.from("notification_outbox").insert([
  {recipient_email:projectContact?.client_email??user.email??null,recipient_user_id:user.id,template_key:"payment_proof_received",payload:{title:"Your transfer proof was received",message:"GTECH will verify the transfer before crediting your invoice."}},
  ...(process.env.GTECH_ADMIN_EMAIL?[{recipient_email:process.env.GTECH_ADMIN_EMAIL,template_key:"payment_proof_admin",payload:{title:"Bank transfer needs verification",message:"A client submitted payment evidence for invoice "+invoiceId+". Amount: NGN "+amount.toLocaleString("en-NG")+"."}}]:[]),
 ]);
 return NextResponse.json({ok:true,paymentId:payment.id,message:"Transfer evidence received. GTECH will verify the transfer before crediting your invoice."},{status:201});
}
