import {NextResponse} from "next/server";
import {z} from "zod";
import {getAdminContext} from "@/lib/auth/management";
import {createAdminClient} from "@/lib/supabase/admin";
const patchSchema=z.object({
 title:z.string().trim().min(2).max(120).optional(),
 description:z.string().trim().max(1000).optional(),
 category:z.string().trim().min(2).max(60).optional(),
 altText:z.string().trim().min(5).max(240).optional(),
 isPublished:z.boolean().optional(),
}).strict();
export async function PATCH(request:Request,{params}:{params:Promise<{id:string}>}){
 const context=await getAdminContext();if(!context)return NextResponse.json({error:"Director/manager access required."},{status:403});
 const {id}=await params;let body:unknown;try{body=await request.json();}catch{return NextResponse.json({error:"Invalid update."},{status:400});}
 const parsed=patchSchema.safeParse(body);if(!parsed.success||!Object.keys(parsed.data).length)return NextResponse.json({error:"No valid portfolio changes supplied."},{status:400});
 const admin=createAdminClient();const {data:item}=await admin.from("portfolio_items").select("id,source_type,consent_id").eq("id",id).maybeSingle();
 if(!item)return NextResponse.json({error:"Portfolio item not found."},{status:404});
 if(parsed.data.isPublished===true&&item.source_type==="client_consent"){
  const {data:consent}=await admin.from("media_consents").select("id,purpose,granted,withdrawn_at").eq("id",item.consent_id).maybeSingle();
  if(!consent||consent.purpose!=="portfolio"||!consent.granted||consent.withdrawn_at)return NextResponse.json({error:"This item cannot be published because its portfolio consent is not active."},{status:403});
 }
 const update={...(parsed.data.title!==undefined?{title:parsed.data.title}:{}),...(parsed.data.description!==undefined?{description:parsed.data.description}:{}),...(parsed.data.category!==undefined?{category:parsed.data.category}:{}),...(parsed.data.altText!==undefined?{alt_text:parsed.data.altText}:{}),...(parsed.data.isPublished!==undefined?{is_published:parsed.data.isPublished}:{})};
 const {error}=await admin.from("portfolio_items").update(update).eq("id",id);
 if(error)return NextResponse.json({error:"Could not update portfolio item."},{status:500});
 await admin.from("audit_log").insert({actor_id:context.user.id,action:"portfolio.item_updated",entity_type:"portfolio_item",entity_id:id,after_data:update});
 return NextResponse.json({ok:true});
}
export async function DELETE(_request:Request,{params}:{params:Promise<{id:string}>}){
 const context=await getAdminContext();if(!context)return NextResponse.json({error:"Director/manager access required."},{status:403});
 const {id}=await params;const admin=createAdminClient();
 const {data:item}=await admin.from("portfolio_items").select("id,title,storage_path").eq("id",id).maybeSingle();
 if(!item)return NextResponse.json({error:"Portfolio item not found."},{status:404});
 const {error}=await admin.from("portfolio_items").delete().eq("id",id);
 if(error)return NextResponse.json({error:"Could not delete portfolio record."},{status:500});
 const {error:storageError}=await admin.storage.from("portfolio").remove([item.storage_path]);
 await admin.from("audit_log").insert({actor_id:context.user.id,action:"portfolio.item_deleted",entity_type:"portfolio_item",entity_id:id,before_data:{title:item.title,storage_path:item.storage_path}});
 if(storageError)return NextResponse.json({ok:true,warning:"Record deleted, but the media file needs manual cleanup."});
 return NextResponse.json({ok:true});
}
