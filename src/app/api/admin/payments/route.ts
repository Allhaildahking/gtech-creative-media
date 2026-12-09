import { NextResponse } from "next/server";
import { z } from "zod";
import { getManagementContext } from "@/lib/auth/management";
import { createAdminClient } from "@/lib/supabase/admin";

const schema=z.object({
  invoiceId:z.string().uuid(),
  amountNgn:z.number().finite().positive().max(100000000),
  provider:z.enum(["bank_transfer","cash"]),
  providerReference:z.string().trim().max(120).nullable().optional(),
}).strict();

export async function POST(request:Request){
  const context=await getManagementContext();
  if(!context)return NextResponse.json({error:"Management access required."},{status:403});
  let body:unknown;
  try{body=await request.json();}catch{return NextResponse.json({error:"Invalid request."},{status:400});}
  const parsed=schema.safeParse(body);
  if(!parsed.success)return NextResponse.json({error:"Enter a valid invoice, amount and payment method."},{status:400});

  const admin=createAdminClient();
  const {data,error}=await admin.rpc("record_manual_payment",{
    p_actor_id:context.user.id,
    p_invoice_id:parsed.data.invoiceId,
    p_amount_ngn:parsed.data.amountNgn,
    p_provider:parsed.data.provider,
    p_provider_reference:parsed.data.providerReference||null,
  });
  if(error)return NextResponse.json({error:error.message},{status:409});
  return NextResponse.json({ok:true,paymentId:data,status:"succeeded"});
}
