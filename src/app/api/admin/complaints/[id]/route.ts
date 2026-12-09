import {NextResponse} from "next/server";
import {z} from "zod";
import {getAdminContext} from "@/lib/auth/management";
import {createAdminClient} from "@/lib/supabase/admin";
const schema=z.object({status:z.enum(["received","under_review","awaiting_client","in_progress","resolved","closed"]),resolutionNote:z.string().max(3000).default("")}).strict();
export async function PATCH(request:Request,{params}:{params:Promise<{id:string}>}){
 const context=await getAdminContext();if(!context)return NextResponse.json({error:"Director/manager access required."},{status:403});
 const {id}=await params;let body:unknown;try{body=await request.json()}catch{return NextResponse.json({error:"Invalid request."},{status:400})}
 const parsed=schema.safeParse(body);if(!parsed.success)return NextResponse.json({error:"Invalid complaint update."},{status:400});
 const admin=createAdminClient();const {data:before}=await admin.from("project_complaints").select("status").eq("id",id).maybeSingle();if(!before)return NextResponse.json({error:"Complaint not found."},{status:404});
 const {error}=await admin.from("project_complaints").update({status:parsed.data.status,resolution_note:parsed.data.resolutionNote,resolved_at:parsed.data.status==="resolved"?new Date().toISOString():null}).eq("id",id);
 if(error)return NextResponse.json({error:"Could not update complaint."},{status:500});
 await admin.from("audit_log").insert({actor_id:context.user.id,action:"complaint.updated",entity_type:"project_complaint",entity_id:id,before_data:before,after_data:parsed.data});
 return NextResponse.json({ok:true});
}
