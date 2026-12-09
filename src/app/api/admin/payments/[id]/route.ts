import { NextResponse } from "next/server";
import { z } from "zod";
import { getManagementContext } from "@/lib/auth/management";
import { createAdminClient } from "@/lib/supabase/admin";
const schema=z.object({status:z.enum(["succeeded","failed"])}).strict();

export async function PATCH(request:Request,{params}:{params:Promise<{id:string}>}){
  const context=await getManagementContext();
  if(!context)return NextResponse.json({error:"Management access required."},{status:403});
  const {id}=await params;
  if(!/^[0-9a-f-]{36}$/i.test(id))return NextResponse.json({error:"Invalid payment."},{status:400});
  let body:unknown;
  try{body=await request.json();}catch{return NextResponse.json({error:"Invalid request."},{status:400});}
  const parsed=schema.safeParse(body);
  if(!parsed.success)return NextResponse.json({error:"Invalid verification status."},{status:400});

  const admin=createAdminClient();
  const {data,error}=await admin.rpc("verify_pending_payment",{
    p_actor_id:context.user.id,
    p_payment_id:id,
    p_approved:parsed.data.status==="succeeded",
  });
  if(error)return NextResponse.json({error:error.message},{status:409});
  return NextResponse.json({ok:Boolean(data)});
}
