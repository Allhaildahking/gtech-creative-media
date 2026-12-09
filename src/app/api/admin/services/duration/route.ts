import {NextResponse} from "next/server";
import {z} from "zod";
import {getAdminContext} from "@/lib/auth/management";
import {createAdminClient} from "@/lib/supabase/admin";
const schema=z.object({serviceId:z.string().uuid(),durationMinutes:z.number().int().min(15).max(1440)}).strict();
export async function PATCH(request:Request){
 const context=await getAdminContext();if(!context)return NextResponse.json({error:"Director/manager access required."},{status:403});
 let body:unknown;try{body=await request.json()}catch{return NextResponse.json({error:"Invalid request."},{status:400})}
 const parsed=schema.safeParse(body);if(!parsed.success)return NextResponse.json({error:"Duration must be between 15 minutes and 24 hours."},{status:400});
 const admin=createAdminClient();const {data:before}=await admin.from("services").select("default_duration_minutes,duration_is_configured").eq("id",parsed.data.serviceId).maybeSingle();
 if(!before)return NextResponse.json({error:"Service not found."},{status:404});
 const {error}=await admin.from("services").update({default_duration_minutes:parsed.data.durationMinutes,duration_is_configured:true}).eq("id",parsed.data.serviceId);
 if(error)return NextResponse.json({error:"Could not save service duration."},{status:500});
 await admin.from("audit_log").insert({actor_id:context.user.id,action:"service.duration_configured",entity_type:"service",entity_id:parsed.data.serviceId,before_data:before,after_data:{default_duration_minutes:parsed.data.durationMinutes,duration_is_configured:true}});
 return NextResponse.json({ok:true});
}
