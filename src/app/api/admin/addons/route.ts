import {NextResponse} from "next/server";
import {z} from "zod";
import {getAdminContext} from "@/lib/auth/management";
import {createAdminClient} from "@/lib/supabase/admin";
const schema=z.object({serviceId:z.string().uuid().nullable().optional(),name:z.string().trim().min(2).max(120),description:z.string().max(1000).default(""),priceNgn:z.number().finite().min(0).max(100000000),isActive:z.boolean().default(true)}).strict();
export async function POST(request:Request){
 const context=await getAdminContext();if(!context)return NextResponse.json({error:"Director/manager access required."},{status:403});
 let body:unknown;try{body=await request.json()}catch{return NextResponse.json({error:"Invalid add-on."},{status:400})}
 const parsed=schema.safeParse(body);if(!parsed.success)return NextResponse.json({error:"Check add-on name and price."},{status:400});
 const admin=createAdminClient();const {data,error}=await admin.from("service_addons").insert({service_id:parsed.data.serviceId??null,name:parsed.data.name,description:parsed.data.description,price_ngn:parsed.data.priceNgn,is_active:parsed.data.isActive}).select("id").single();
 if(error||!data)return NextResponse.json({error:"Could not create add-on."},{status:500});
 await admin.from("audit_log").insert({actor_id:context.user.id,action:"service.addon_created",entity_type:"service_addon",entity_id:data.id,after_data:parsed.data});
 return NextResponse.json({ok:true,id:data.id},{status:201});
}
export async function PATCH(request:Request){
 const context=await getAdminContext();if(!context)return NextResponse.json({error:"Director/manager access required."},{status:403});
 let body:unknown;try{body=await request.json()}catch{return NextResponse.json({error:"Invalid add-on."},{status:400})}
 const parsed=schema.extend({id:z.string().uuid()}).safeParse(body);if(!parsed.success)return NextResponse.json({error:"Invalid add-on update."},{status:400});
 const admin=createAdminClient();const {error}=await admin.from("service_addons").update({service_id:parsed.data.serviceId??null,name:parsed.data.name,description:parsed.data.description,price_ngn:parsed.data.priceNgn,is_active:parsed.data.isActive}).eq("id",parsed.data.id);
 if(error)return NextResponse.json({error:"Could not update add-on."},{status:500});
 await admin.from("audit_log").insert({actor_id:context.user.id,action:"service.addon_updated",entity_type:"service_addon",entity_id:parsed.data.id,after_data:parsed.data});
 return NextResponse.json({ok:true});
}
export async function DELETE(request:Request){
 const context=await getAdminContext();if(!context)return NextResponse.json({error:"Director/manager access required."},{status:403});
 const id=new URL(request.url).searchParams.get("id");if(!id||!/^[0-9a-f-]{36}$/i.test(id))return NextResponse.json({error:"Invalid add-on."},{status:400});
 const admin=createAdminClient();const {error}=await admin.from("service_addons").delete().eq("id",id);if(error)return NextResponse.json({error:"Could not delete add-on."},{status:500});
 await admin.from("audit_log").insert({actor_id:context.user.id,action:"service.addon_deleted",entity_type:"service_addon",entity_id:id});
 return NextResponse.json({ok:true});
}
