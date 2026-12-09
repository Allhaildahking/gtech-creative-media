import {NextResponse} from "next/server";
import {z} from "zod";
import {getAdminContext} from "@/lib/auth/management";
import {createAdminClient} from "@/lib/supabase/admin";
const schema=z.object({serviceId:z.string().uuid(),resourceKind:z.enum(["staff","equipment","vehicle","other"]),skill:z.string().trim().min(2).max(80),quantity:z.number().int().min(1).max(20),required:z.boolean().default(true)}).strict();
export async function POST(request:Request){
 const context=await getAdminContext();if(!context)return NextResponse.json({error:"Director/manager access required."},{status:403});
 let body:unknown;try{body=await request.json()}catch{return NextResponse.json({error:"Invalid request."},{status:400})}
 const parsed=schema.safeParse(body);if(!parsed.success)return NextResponse.json({error:"Enter a service, resource type, skill and quantity."},{status:400});
 const admin=createAdminClient();const {data,error}=await admin.from("service_resource_requirements").upsert({service_id:parsed.data.serviceId,resource_kind:parsed.data.resourceKind,skill:parsed.data.skill,quantity:parsed.data.quantity,is_required:parsed.data.required},{onConflict:"service_id,resource_kind,skill"}).select("id").single();
 if(error||!data)return NextResponse.json({error:"Could not save resource requirement."},{status:500});
 await admin.from("audit_log").insert({actor_id:context.user.id,action:"service.resource_requirement_saved",entity_type:"service_resource_requirement",entity_id:data.id,after_data:parsed.data});
 return NextResponse.json({ok:true});
}
export async function DELETE(request:Request){
 const context=await getAdminContext();if(!context)return NextResponse.json({error:"Director/manager access required."},{status:403});
 const url=new URL(request.url);const id=url.searchParams.get("id");if(!id||!/^[0-9a-f-]{36}$/i.test(id))return NextResponse.json({error:"Invalid requirement."},{status:400});
 const admin=createAdminClient();const {error}=await admin.from("service_resource_requirements").delete().eq("id",id);if(error)return NextResponse.json({error:"Could not remove requirement."},{status:500});
 await admin.from("audit_log").insert({actor_id:context.user.id,action:"service.resource_requirement_removed",entity_type:"service_resource_requirement",entity_id:id});
 return NextResponse.json({ok:true});
}
