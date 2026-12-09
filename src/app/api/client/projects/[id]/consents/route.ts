import {NextResponse} from "next/server";
import {z} from "zod";
import {createClient} from "@/lib/supabase/server";
import {createAdminClient} from "@/lib/supabase/admin";
const schema=z.object({
 purpose:z.enum(["website","social_media","advertising","portfolio"]),
 granted:z.boolean(),
 subjectIsMinor:z.boolean().default(false),
 guardianName:z.string().trim().max(100).optional(),
 guardianRelationship:z.string().trim().max(80).optional(),
 guardianConfirmed:z.boolean().default(false),
 evidenceNote:z.string().max(1000).default(""),
}).strict();
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){
 const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();if(!user)return NextResponse.json({error:"Sign in first."},{status:401});
 const {id}=await params;const {data:project}=await supabase.from("projects").select("id").eq("id",id).eq("client_id",user.id).maybeSingle();if(!project)return NextResponse.json({error:"Project not found."},{status:404});
 let body:unknown;try{body=await request.json()}catch{return NextResponse.json({error:"Invalid consent details."},{status:400})}
 const parsed=schema.safeParse(body);if(!parsed.success)return NextResponse.json({error:"Invalid consent selection."},{status:400});
 if(parsed.data.granted&&parsed.data.subjectIsMinor&&(!parsed.data.guardianConfirmed||!parsed.data.guardianName||!parsed.data.guardianRelationship))
  return NextResponse.json({error:"A parent or legal guardian must provide their name, relationship and confirmation for a minor."},{status:400});
 const admin=createAdminClient();const now=new Date().toISOString();
 if(!parsed.data.granted){
  const {data:active}=await admin.from("media_consents").select("id").eq("project_id",id).eq("client_id",user.id).eq("purpose",parsed.data.purpose).eq("granted",true).is("withdrawn_at",null).order("created_at",{ascending:false}).limit(1).maybeSingle();
  if(active){
   const {error}=await admin.from("media_consents").update({granted:false,withdrawn_at:now,evidence_note:parsed.data.evidenceNote}).eq("id",active.id).eq("client_id",user.id);
   if(error)return NextResponse.json({error:"Could not withdraw this permission."},{status:500});
  }else{
   const {error}=await admin.from("media_consents").insert({project_id:id,client_id:user.id,purpose:parsed.data.purpose,granted:false,granted_at:null,withdrawn_at:now,subject_is_minor:parsed.data.subjectIsMinor,guardian_name:null,guardian_relationship:null,guardian_confirmed:false,evidence_note:parsed.data.evidenceNote});
   if(error)return NextResponse.json({error:"Could not record this permission choice."},{status:500});
  }
  return NextResponse.json({ok:true,message:"Your permission has been withdrawn. GTECH will stop future promotional use, and related portfolio items are automatically unpublished."},{status:200});
 }
 const {error}=await admin.from("media_consents").insert({
  project_id:id,client_id:user.id,purpose:parsed.data.purpose,granted:true,granted_at:now,withdrawn_at:null,
  subject_is_minor:parsed.data.subjectIsMinor,guardian_name:parsed.data.guardianName??null,
  guardian_relationship:parsed.data.guardianRelationship??null,guardian_confirmed:parsed.data.guardianConfirmed,
  evidence_note:parsed.data.evidenceNote,
 });
 if(error)return NextResponse.json({error:"Could not record consent."},{status:500});
 return NextResponse.json({ok:true,message:"Your permission has been recorded."},{status:201});
}
