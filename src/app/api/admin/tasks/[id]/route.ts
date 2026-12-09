import {NextResponse} from "next/server";
import {z} from "zod";
import {getAdminContext} from "@/lib/auth/management";
import {createAdminClient} from "@/lib/supabase/admin";
const schema=z.object({status:z.enum(["pending","in_progress","under_review","completed","on_hold"]),assignedTo:z.string().uuid().nullable().optional()}).strict();
export async function PATCH(request:Request,{params}:{params:Promise<{id:string}>}){
 const context=await getAdminContext();if(!context)return NextResponse.json({error:"Director/manager access required."},{status:403});
 const {id}=await params;let body:unknown;try{body=await request.json()}catch{return NextResponse.json({error:"Invalid request."},{status:400})}
 const parsed=schema.safeParse(body);if(!parsed.success)return NextResponse.json({error:"Invalid task update."},{status:400});
 const admin=createAdminClient();const {data:before}=await admin.from("project_tasks").select("status,assigned_to").eq("id",id).maybeSingle();if(!before)return NextResponse.json({error:"Task not found."},{status:404});
 if(parsed.data.assignedTo){const {data:staff}=await admin.from("staff_profiles").select("user_id").eq("user_id",parsed.data.assignedTo).eq("is_active",true).maybeSingle();if(!staff)return NextResponse.json({error:"Assignee must be active staff."},{status:400});}
 const {error}=await admin.from("project_tasks").update({status:parsed.data.status,assigned_to:parsed.data.assignedTo??before.assigned_to}).eq("id",id);if(error)return NextResponse.json({error:"Could not update task."},{status:500});
 await admin.from("audit_log").insert({actor_id:context.user.id,action:"project.task_updated",entity_type:"project_task",entity_id:id,before_data:before,after_data:parsed.data});
 return NextResponse.json({ok:true});
}
