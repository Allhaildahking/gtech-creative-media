import {NextResponse} from "next/server";
import {randomUUID} from "node:crypto";
import {getAdminContext} from "@/lib/auth/management";
import {createAdminClient} from "@/lib/supabase/admin";

const allowedTypes=new Set(["image/jpeg","image/png","image/webp","video/mp4"]);
const maxSize=50*1024*1024;

export async function POST(request:Request){
 const context=await getAdminContext();
 if(!context)return NextResponse.json({error:"Director/manager access required."},{status:403});
 let form:FormData;
 try{form=await request.formData();}catch{return NextResponse.json({error:"Invalid upload form."},{status:400});}
 const title=String(form.get("title")??"").trim();
 const category=String(form.get("category")??"").trim();
 const description=String(form.get("description")??"").trim();
 const altText=String(form.get("altText")??"").trim();
 const isPublished=form.get("isPublished")==="true";
 const sourceType=String(form.get("sourceType")??"owned");
 const consentId=String(form.get("consentId")??"").trim();
 const file=form.get("file");
 if(title.length<2||title.length>120||category.length<2||category.length>60||altText.length<5||altText.length>240||!["owned","client_consent"].includes(sourceType))
  return NextResponse.json({error:"Add a title, category and descriptive alt text."},{status:400});
 if(!(file instanceof File)||!allowedTypes.has(file.type)||file.size<=0||file.size>maxSize)
  return NextResponse.json({error:"Choose a JPG, PNG, WebP or MP4 file up to 50 MB."},{status:400});
 const extension=file.type==="image/jpeg"?"jpg":file.type==="image/png"?"png":file.type==="image/webp"?"webp":"mp4";
 const path=randomUUID()+"."+extension;
 const admin=createAdminClient();
 if(sourceType==="client_consent"){
  if(!/^[0-9a-f-]{36}$/i.test(consentId))return NextResponse.json({error:"Choose a recorded portfolio consent for client media."},{status:400});
  const {data:consent}=await admin.from("media_consents").select("id,purpose,granted,withdrawn_at").eq("id",consentId).maybeSingle();
  if(!consent||consent.purpose!=="portfolio"||!consent.granted||consent.withdrawn_at)return NextResponse.json({error:"That portfolio consent is not active. Ask the client for permission before publishing."},{status:403});
 }
 const {error:uploadError}=await admin.storage.from("portfolio").upload(path,await file.arrayBuffer(),{contentType:file.type,upsert:false});
 if(uploadError)return NextResponse.json({error:"Could not upload this portfolio file."},{status:503});
 const {data,error}=await admin.from("portfolio_items").insert({
  title,category,description,alt_text:altText,storage_path:path,
  media_type:file.type==="video/mp4"?"video":"image",is_published:isPublished,source_type:sourceType,consent_id:sourceType==="client_consent"?consentId:null,created_by:context.user.id,
 }).select("id").single();
 if(error||!data){await admin.storage.from("portfolio").remove([path]);return NextResponse.json({error:"Could not save the portfolio record."},{status:500});}
 await admin.from("audit_log").insert({actor_id:context.user.id,action:"portfolio.item_created",entity_type:"portfolio_item",entity_id:data.id,after_data:{title,category,is_published:isPublished,media_type:file.type==="video/mp4"?"video":"image"}});
 return NextResponse.json({ok:true,id:data.id},{status:201});
}
