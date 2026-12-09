import {NextResponse} from "next/server";
import {z} from "zod";
import {getAdminContext} from "@/lib/auth/management";
import {createAdminClient} from "@/lib/supabase/admin";
const schema=z.object({status:z.enum(["approved","rejected"])}).strict();
export async function PATCH(request:Request,{params}:{params:Promise<{id:string}>}){
 const context=await getAdminContext();if(!context)return NextResponse.json({error:"Director/manager access required."},{status:403});
 const {id}=await params;let body:unknown;try{body=await request.json()}catch{return NextResponse.json({error:"Invalid request."},{status:400})}
 const parsed=schema.safeParse(body);if(!parsed.success)return NextResponse.json({error:"Invalid leave decision."},{status:400});
 const admin=createAdminClient();const {data:leave}=await admin.from("staff_leave_requests").select("id,status").eq("id",id).maybeSingle();if(!leave||leave.status!=="pending")return NextResponse.json({error:"Leave request not found or already reviewed."},{status:409});
 const {error}=await admin.from("staff_leave_requests").update({status:parsed.data.status,reviewed_by:context.user.id,reviewed_at:new Date().toISOString()}).eq("id",id);
 if(error)return NextResponse.json({error:error.code==="23P01"?"This leave request overlaps an existing booking or resource hold. Reschedule the booking or adjust the leave dates.":error.code==="22023"?"This staff member does not yet have a scheduling resource. Configure the staff resource before approving leave.":"Could not update leave request."},{status:error.code==="23P01"||error.code==="22023"?409:500});
 await admin.from("audit_log").insert({actor_id:context.user.id,action:"staff.leave_reviewed",entity_type:"staff_leave_request",entity_id:id,after_data:parsed.data});
 return NextResponse.json({ok:true});
}
