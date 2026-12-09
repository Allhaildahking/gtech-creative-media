import {NextResponse} from "next/server";
import {z} from "zod";
import {getAdminContext} from "@/lib/auth/management";
import {createAdminClient} from "@/lib/supabase/admin";
const schema=z.object({title:z.string().trim().min(2).max(150),storagePrefix:z.string().min(10).max(500),expiryDays:z.number().int().min(1).max(365).default(30)}).strict();
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){
 const context=await getAdminContext();if(!context)return NextResponse.json({error:"Director/manager access required."},{status:403});
 const {id}=await params;let body:unknown;try{body=await request.json()}catch{return NextResponse.json({error:"Invalid delivery details."},{status:400})}
 const parsed=schema.safeParse(body);if(!parsed.success||!parsed.data.storagePrefix.startsWith(id+"/"))return NextResponse.json({error:"Invalid delivery file or title."},{status:400});
 const admin=createAdminClient();const {data:project}=await admin.from("projects").select("id").eq("id",id).maybeSingle();if(!project)return NextResponse.json({error:"Project not found."},{status:404});
 const parts=parsed.data.storagePrefix.split("/");const folder=parts.slice(0,-1).join("/");const fileName=parts[parts.length-1];
 const {data:files,error:listError}=await admin.storage.from("client-deliveries").list(folder,{search:fileName,limit:10});
 if(listError||!files?.some(file=>file.name===fileName))return NextResponse.json({error:"Upload not found. Upload the file before registering delivery."},{status:409});
 const expiresAt=new Date(Date.now()+parsed.data.expiryDays*86400000).toISOString();
 const {data:delivery,error}=await admin.from("project_deliveries").insert({
  project_id:id,title:parsed.data.title,storage_bucket:"client-deliveries",storage_prefix:parsed.data.storagePrefix,
  available_at:new Date().toISOString(),expires_at:expiresAt,download_enabled:false,created_by:context.user.id,
 }).select("id").single();
 if(error||!delivery)return NextResponse.json({error:"Could not register delivery."},{status:500});
 await admin.from("audit_log").insert({actor_id:context.user.id,action:"project.delivery_uploaded",entity_type:"project_delivery",entity_id:delivery.id,after_data:{title:parsed.data.title,storage_prefix:parsed.data.storagePrefix,expires_at:expiresAt}});
 return NextResponse.json({ok:true,deliveryId:delivery.id},{status:201});
}
