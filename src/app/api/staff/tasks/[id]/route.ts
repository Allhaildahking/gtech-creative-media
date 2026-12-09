import {NextResponse} from "next/server";
import {z} from "zod";
import {createClient} from "@/lib/supabase/server";
import {createAdminClient} from "@/lib/supabase/admin";
const schema=z.object({status:z.enum(["pending","in_progress","under_review","completed","on_hold"])}).strict();
export async function PATCH(request:Request,{params}:{params:Promise<{id:string}>}){
 const session=await createClient();const {data:{user}}=await session.auth.getUser();if(!user)return NextResponse.json({error:"Sign in first."},{status:401});
 const {data:profile}=await session.from("profiles").select("role").eq("id",user.id).maybeSingle();if(profile?.role!=="staff")return NextResponse.json({error:"Staff access required."},{status:403});
 const {id}=await params;let body:unknown;try{body=await request.json()}catch{return NextResponse.json({error:"Invalid request."},{status:400})}
 const parsed=schema.safeParse(body);if(!parsed.success)return NextResponse.json({error:"Invalid task status."},{status:400});
 const {data:task}=await session.from("project_tasks").select("id,status").eq("id",id).eq("assigned_to",user.id).maybeSingle();if(!task)return NextResponse.json({error:"Task not found or not assigned to you."},{status:404});
 const admin=createAdminClient();const {error}=await admin.from("project_tasks").update({status:parsed.data.status}).eq("id",id).eq("assigned_to",user.id);if(error)return NextResponse.json({error:"Could not update task."},{status:500});
 await admin.from("audit_log").insert({actor_id:user.id,action:"staff.task_status_updated",entity_type:"project_task",entity_id:id,before_data:{status:task.status},after_data:parsed.data});
 return NextResponse.json({ok:true});
}
