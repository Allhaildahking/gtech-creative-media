import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminContext } from "@/lib/auth/management";
import { createAdminClient } from "@/lib/supabase/admin";
const schema=z.object({action:z.enum(["approve","reject"]),reason:z.string().max(1000).optional()}).strict();
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){
 const context=await getAdminContext();if(!context)return NextResponse.json({error:"Director/manager access required."},{status:403});
 const {id}=await params;if(!/^[0-9a-f-]{36}$/i.test(id))return NextResponse.json({error:"Invalid booking."},{status:400});
 let body:unknown;try{body=await request.json()}catch{return NextResponse.json({error:"Invalid request."},{status:400})}
 const parsed=schema.safeParse(body);if(!parsed.success)return NextResponse.json({error:"Invalid booking action."},{status:400});
 const admin=createAdminClient();
 const {data,error}=parsed.data.action==="approve"
  ? await admin.rpc("confirm_booking_after_deposit",{p_booking_request_id:id,p_approved_by:context.user.id})
  : await admin.rpc("reject_booking_request",{p_booking_request_id:id,p_actor_id:context.user.id,p_reason:parsed.data.reason||"Not approved"});
 if(error)return NextResponse.json({error:error.message},{status:409});
 return NextResponse.json({ok:Boolean(data)});
}
