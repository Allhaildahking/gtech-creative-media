import {NextResponse} from "next/server";
import {z} from "zod";
import {getAdminContext} from "@/lib/auth/management";
import {createAdminClient} from "@/lib/supabase/admin";
const schema=z.object({status:z.enum(["approved","rejected","hidden"]),publicResponse:z.string().max(2000).default("")}).strict();
export async function PATCH(request:Request,{params}:{params:Promise<{id:string}>}){
 const context=await getAdminContext();if(!context)return NextResponse.json({error:"Director/manager access required."},{status:403});
 const {id}=await params;let body:unknown;try{body=await request.json()}catch{return NextResponse.json({error:"Invalid request."},{status:400})}
 const parsed=schema.safeParse(body);if(!parsed.success)return NextResponse.json({error:"Invalid review decision."},{status:400});
 const admin=createAdminClient();const {data:before}=await admin.from("client_reviews").select("status").eq("id",id).maybeSingle();if(!before)return NextResponse.json({error:"Review not found."},{status:404});
 const {error}=await admin.from("client_reviews").update({status:parsed.data.status,public_response:parsed.data.publicResponse,moderated_by:context.user.id,moderated_at:new Date().toISOString()}).eq("id",id);
 if(error)return NextResponse.json({error:"Could not update review."},{status:500});
 await admin.from("audit_log").insert({actor_id:context.user.id,action:"review.moderated",entity_type:"client_review",entity_id:id,before_data:before,after_data:parsed.data});
 return NextResponse.json({ok:true});
}
