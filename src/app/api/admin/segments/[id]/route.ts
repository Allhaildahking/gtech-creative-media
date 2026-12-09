import {NextResponse} from "next/server";
import {z} from "zod";
import {getAdminContext} from "@/lib/auth/management";
import {createAdminClient} from "@/lib/supabase/admin";
const schema=z.object({startsAt:z.string().datetime({offset:true}),endsAt:z.string().datetime({offset:true}),location:z.string().trim().min(3).max(300),label:z.string().trim().min(2).max(120)}).strict();
export async function PATCH(request:Request,{params}:{params:Promise<{id:string}>}){
 const context=await getAdminContext();if(!context)return NextResponse.json({error:"Director/manager access required."},{status:403});
 const {id}=await params;let body:unknown;try{body=await request.json()}catch{return NextResponse.json({error:"Invalid request."},{status:400})}
 const parsed=schema.safeParse(body);if(!parsed.success||new Date(parsed.data.endsAt)<=new Date(parsed.data.startsAt))return NextResponse.json({error:"Choose a valid event time range."},{status:400});
 const admin=createAdminClient();const {data:segment}=await admin.from("event_segments").select("id,project_id,starts_at,ends_at,location_text,label").eq("id",id).maybeSingle();if(!segment)return NextResponse.json({error:"Event segment not found."},{status:404});
 const {data:active}=await admin.from("booking_requests").select("id,status").eq("project_id",segment.project_id).in("status",["slot_held","deposit_pending","deposit_verified_pending_approval","confirmed","in_progress"]).limit(1);
 if(active?.length)return NextResponse.json({error:"This project has an active hold or confirmed booking. Process a reschedule request before changing the schedule."},{status:409});
 const {error}=await admin.from("event_segments").update({starts_at:parsed.data.startsAt,ends_at:parsed.data.endsAt,location_text:parsed.data.location,label:parsed.data.label,duration_pending:false}).eq("id",id);
 if(error)return NextResponse.json({error:"Could not update event segment."},{status:500});
 await admin.from("audit_log").insert({actor_id:context.user.id,action:"project.event_segment_confirmed",entity_type:"event_segment",entity_id:id,before_data:segment,after_data:parsed.data});
 return NextResponse.json({ok:true});
}
