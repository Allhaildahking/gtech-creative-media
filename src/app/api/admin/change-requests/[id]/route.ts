import {NextResponse} from "next/server";
import {z} from "zod";
import {getAdminContext} from "@/lib/auth/management";
import {createAdminClient} from "@/lib/supabase/admin";
const schema=z.object({approved:z.boolean(),reviewNote:z.string().max(2000).default("")}).strict();
export async function PATCH(request:Request,{params}:{params:Promise<{id:string}>}){
 const context=await getAdminContext();if(!context)return NextResponse.json({error:"Director/manager access required."},{status:403});
 const {id}=await params;let body:unknown;try{body=await request.json()}catch{return NextResponse.json({error:"Invalid request."},{status:400})}
 const parsed=schema.safeParse(body);if(!parsed.success)return NextResponse.json({error:"Invalid decision."},{status:400});
 const admin=createAdminClient();const {data,error}=await admin.rpc("resolve_client_change_request",{p_request_id:id,p_actor_id:context.user.id,p_approved:parsed.data.approved,p_review_note:parsed.data.reviewNote});
 if(error)return NextResponse.json({error:error.message},{status:409});
 const {data:change}=await admin.from("client_change_requests").select("project_id,client_id,request_type").eq("id",id).maybeSingle();
 if(change){const {data:project}=await admin.from("projects").select("client_email,project_ref").eq("id",change.project_id).maybeSingle();if(project?.client_email)await admin.from("notification_outbox").insert({recipient_email:project.client_email,template_key:"change_request_reviewed",payload:{title:"Update on your "+change.request_type+" request",message:"Your request for project "+project.project_ref+" was "+(parsed.data.approved?"approved":"not approved")+". "+parsed.data.reviewNote}});}
 return NextResponse.json({ok:Boolean(data)});
}
