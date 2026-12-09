import {NextResponse} from "next/server";
import {z} from "zod";
import {getAdminContext} from "@/lib/auth/management";
import {createAdminClient} from "@/lib/supabase/admin";
const schema=z.object({resourceId:z.string().uuid(),dayOfWeek:z.number().int().min(0).max(6),startsAt:z.string().regex(/^([01]\\d|2[0-3]):[0-5]\\d$/),endsAt:z.string().regex(/^([01]\\d|2[0-3]):[0-5]\\d$/)}).strict();
export async function POST(request:Request){
 const context=await getAdminContext();if(!context)return NextResponse.json({error:"Director/manager access required."},{status:403});
 let body:unknown;try{body=await request.json()}catch{return NextResponse.json({error:"Invalid request."},{status:400})}
 const parsed=schema.safeParse(body);if(!parsed.success||parsed.data.startsAt>=parsed.data.endsAt)return NextResponse.json({error:"Choose a valid weekday and time range."},{status:400});
 const admin=createAdminClient();const {data:resource}=await admin.from("resources").select("id,kind").eq("id",parsed.data.resourceId).maybeSingle();
 if(!resource)return NextResponse.json({error:"Resource not found."},{status:404});
 const {error}=await admin.from("resource_weekly_availability").upsert({
  resource_id:resource.id,day_of_week:parsed.data.dayOfWeek,starts_at:parsed.data.startsAt,ends_at:parsed.data.endsAt,timezone:"Africa/Lagos"
 },{onConflict:"resource_id,day_of_week,starts_at,ends_at"});
 if(error)return NextResponse.json({error:"Could not save availability. Check whether this time already exists."},{status:500});
 await admin.from("audit_log").insert({actor_id:context.user.id,action:"resource.availability_saved",entity_type:"resource",entity_id:resource.id,after_data:parsed.data});
 return NextResponse.json({ok:true});
}
