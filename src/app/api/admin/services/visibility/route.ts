import {NextResponse} from "next/server";
import {z} from "zod";
import {getAdminContext} from "@/lib/auth/management";
import {createAdminClient} from "@/lib/supabase/admin";
const schema=z.object({serviceId:z.string().uuid(),isPublished:z.boolean()}).strict();
export async function PATCH(request:Request){
 const context=await getAdminContext();if(!context)return NextResponse.json({error:"Director/manager access required."},{status:403});
 let body:unknown;try{body=await request.json()}catch{return NextResponse.json({error:"Invalid request."},{status:400})}
 const parsed=schema.safeParse(body);if(!parsed.success)return NextResponse.json({error:"Invalid visibility setting."},{status:400});
 const admin=createAdminClient();const {data:before}=await admin.from("services").select("is_published").eq("id",parsed.data.serviceId).maybeSingle();if(!before)return NextResponse.json({error:"Service not found."},{status:404});
 const {error}=await admin.from("services").update({is_published:parsed.data.isPublished}).eq("id",parsed.data.serviceId);if(error)return NextResponse.json({error:"Could not update service visibility."},{status:500});
 await admin.from("audit_log").insert({actor_id:context.user.id,action:"service.visibility_changed",entity_type:"service",entity_id:parsed.data.serviceId,before_data:before,after_data:parsed.data});
 return NextResponse.json({ok:true});
}
