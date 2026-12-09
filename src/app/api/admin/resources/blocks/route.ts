import {NextResponse} from "next/server";
import {z} from "zod";
import {getAdminContext} from "@/lib/auth/management";
import {createAdminClient} from "@/lib/supabase/admin";
const schema=z.object({resourceId:z.string().uuid(),label:z.string().trim().min(2).max(120),startsAt:z.string().datetime({offset:true}),endsAt:z.string().datetime({offset:true}),kind:z.enum(["manual_block","maintenance"])}).strict();
export async function POST(request:Request){
 const context=await getAdminContext();if(!context)return NextResponse.json({error:"Director/manager access required."},{status:403});
 let body:unknown;try{body=await request.json()}catch{return NextResponse.json({error:"Invalid request."},{status:400})}
 const parsed=schema.safeParse(body);if(!parsed.success||new Date(parsed.data.endsAt)<=new Date(parsed.data.startsAt))return NextResponse.json({error:"Choose a valid resource and time range."},{status:400});
 const admin=createAdminClient();const {data,error}=await admin.from("resource_allocations").insert({
  resource_id:parsed.data.resourceId,allocation_kind:parsed.data.kind,label:parsed.data.label,
  starts_at:parsed.data.startsAt,ends_at:parsed.data.endsAt,event_segment_id:null,booking_request_id:null,
 }).select("id").single();
 if(error)return NextResponse.json({error:error.code==="23P01"?"This resource is already allocated during that time.":"Could not create resource block."},{status:409});
 await admin.from("audit_log").insert({actor_id:context.user.id,action:"resource.block_created",entity_type:"resource_allocation",entity_id:data.id,after_data:parsed.data});
 return NextResponse.json({ok:true,id:data.id});
}
