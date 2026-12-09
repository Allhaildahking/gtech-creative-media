import {NextResponse} from "next/server";
import {z} from "zod";
import {getAdminContext} from "@/lib/auth/management";
import {createAdminClient} from "@/lib/supabase/admin";
const schema=z.object({downloadEnabled:z.boolean()}).strict();
export async function PATCH(request:Request,{params}:{params:Promise<{id:string}>}){
 const context=await getAdminContext();if(!context)return NextResponse.json({error:"Director/manager access required."},{status:403});
 const {id}=await params;let body:unknown;try{body=await request.json()}catch{return NextResponse.json({error:"Invalid request."},{status:400})}
 const parsed=schema.safeParse(body);if(!parsed.success)return NextResponse.json({error:"Invalid delivery setting."},{status:400});
 const admin=createAdminClient();const {data:delivery}=await admin.from("project_deliveries").select("id,project_id,download_enabled").eq("id",id).maybeSingle();if(!delivery)return NextResponse.json({error:"Delivery not found."},{status:404});
 if(parsed.data.downloadEnabled){
  const {data:unpaid}=await admin.from("invoices").select("id,status").eq("project_id",delivery.project_id).not("status","in",'("paid","void")').limit(1);
  if(unpaid?.length)return NextResponse.json({error:"Final downloads stay locked until every invoice is paid."},{status:409});
 }
 const {error}=await admin.from("project_deliveries").update({download_enabled:parsed.data.downloadEnabled}).eq("id",id);
 if(error)return NextResponse.json({error:"Could not update delivery access."},{status:500});
 await admin.from("audit_log").insert({actor_id:context.user.id,action:"project.delivery_access_changed",entity_type:"project_delivery",entity_id:id,before_data:{download_enabled:delivery.download_enabled},after_data:{download_enabled:parsed.data.downloadEnabled}});
 return NextResponse.json({ok:true});
}
