import {NextResponse} from "next/server";
import {randomUUID} from "node:crypto";
import {z} from "zod";
import {getAdminContext} from "@/lib/auth/management";
import {createAdminClient} from "@/lib/supabase/admin";
const schema=z.object({fileName:z.string().trim().min(1).max(180),contentType:z.enum(["image/jpeg","image/png","image/webp","video/mp4","application/pdf","application/zip"]),size:z.number().int().positive().max(1024*1024*1024)}).strict();
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){
 const context=await getAdminContext();if(!context)return NextResponse.json({error:"Director/manager access required."},{status:403});
 const {id}=await params;let body:unknown;try{body=await request.json()}catch{return NextResponse.json({error:"Invalid upload request."},{status:400})}
 const parsed=schema.safeParse(body);if(!parsed.success)return NextResponse.json({error:"Unsupported file or file exceeds 1 GB."},{status:400});
 const admin=createAdminClient();const {data:project}=await admin.from("projects").select("id").eq("id",id).maybeSingle();if(!project)return NextResponse.json({error:"Project not found."},{status:404});
 const safeName=parsed.data.fileName.replace(/[^a-zA-Z0-9._-]/g,"_");
 const path=id+"/"+randomUUID()+"-"+safeName;
 const {data,error}=await admin.storage.from("client-deliveries").createSignedUploadUrl(path);
 if(error||!data)return NextResponse.json({error:"Could not create a secure upload link."},{status:503});
 return NextResponse.json({path,token:data.token,signedUrl:data.signedUrl,contentType:parsed.data.contentType});
}
