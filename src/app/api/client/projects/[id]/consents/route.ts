import {NextResponse} from "next/server";
import {z} from "zod";
import {createClient} from "@/lib/supabase/server";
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
 const now=new Date().toISOString();
 const {error}=await supabase.from("media_consents").insert({
  project_id:id,client_id:user.id,purpose:parsed.data.purpose,granted:parsed.data.granted,
  granted_at:parsed.data.granted?now:null,withdrawn_at:parsed.data.granted?null:now,
  subject_is_minor:parsed.data.subjectIsMinor,guardian_name:parsed.data.granted?parsed.data.guardianName??null:null,
  guardian_relationship:parsed.data.granted?parsed.data.guardianRelationship??null:null,
  guardian_confirmed:parsed.data.granted&&parsed.data.guardianConfirmed,evidence_note:parsed.data.evidenceNote,
 });
 if(error)return NextResponse.json({error:"Could not record consent."},{status:500});
 return NextResponse.json({ok:true,message:parsed.data.granted?"Your permission has been recorded.":"Your permission has been withdrawn. GTECH will stop future promotional use and review any existing material under its control."},{status:201});
}
