import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminContext } from "@/lib/auth/management";
import { createAdminClient } from "@/lib/supabase/admin";
const schema=z.object({status:z.enum(["new","contacted","quoted","converted","closed","spam"]),internalNotes:z.string().max(5000)}).strict();
export async function PATCH(request:Request,{params}:{params:Promise<{id:string}>}){
 const context=await getAdminContext();if(!context)return NextResponse.json({error:"Management access required."},{status:403});
 const {id}=await params;if(!/^[0-9a-f-]{36}$/i.test(id))return NextResponse.json({error:"Invalid enquiry."},{status:400});
 let body:unknown;try{body=await request.json()}catch{return NextResponse.json({error:"Invalid request."},{status:400})}
 const parsed=schema.safeParse(body);if(!parsed.success)return NextResponse.json({error:"Invalid enquiry update."},{status:400});
 const admin=createAdminClient();const {data:before}=await admin.from("enquiries").select("status,internal_notes").eq("id",id).maybeSingle();
 if(!before)return NextResponse.json({error:"Enquiry not found."},{status:404});
 const {error}=await admin.from("enquiries").update({status:parsed.data.status,internal_notes:parsed.data.internalNotes}).eq("id",id);
 if(error)return NextResponse.json({error:"Could not save enquiry."},{status:500});
 await admin.from("audit_log").insert({actor_id:context.user.id,action:"enquiry.updated",entity_type:"enquiry",entity_id:id,before_data:before,after_data:parsed.data});
 return NextResponse.json({ok:true});
}
