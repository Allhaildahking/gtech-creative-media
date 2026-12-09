import {NextResponse} from "next/server";
import {z} from "zod";
import {getAdminContext} from "@/lib/auth/management";
import {createAdminClient} from "@/lib/supabase/admin";
const schema=z.object({title:z.string().trim().min(2).max(150),description:z.string().max(2000).default(""),assignedTo:z.string().uuid().nullable().optional(),dueAt:z.string().datetime({offset:true}).nullable().optional()}).strict();
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){
 const context=await getAdminContext();if(!context)return NextResponse.json({error:"Director/manager access required."},{status:403});
 const {id}=await params;let body:unknown;try{body=await request.json()}catch{return NextResponse.json({error:"Invalid request."},{status:400})}
 const parsed=schema.safeParse(body);if(!parsed.success)return NextResponse.json({error:"Enter a task title and valid details."},{status:400});
 const admin=createAdminClient();const {data:project}=await admin.from("projects").select("id").eq("id",id).maybeSingle();if(!project)return NextResponse.json({error:"Project not found."},{status:404});
 if(parsed.data.assignedTo){const {data:staff}=await admin.from("staff_profiles").select("user_id").eq("user_id",parsed.data.assignedTo).eq("is_active",true).maybeSingle();if(!staff)return NextResponse.json({error:"Assignee must be an active GTECH staff member."},{status:400});}
 const {data:task,error}=await admin.from("project_tasks").insert({project_id:id,title:parsed.data.title,description:parsed.data.description,assigned_to:parsed.data.assignedTo??null,due_at:parsed.data.dueAt??null,created_by:context.user.id}).select("id").single();
 if(error||!task)return NextResponse.json({error:"Could not create task."},{status:500});
 await admin.from("audit_log").insert({actor_id:context.user.id,action:"project.task_created",entity_type:"project_task",entity_id:task.id,after_data:parsed.data});
 return NextResponse.json({ok:true,taskId:task.id},{status:201});
}
