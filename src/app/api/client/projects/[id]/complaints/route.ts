import {NextResponse} from "next/server";
import {z} from "zod";
import {createClient} from "@/lib/supabase/server";
const schema=z.object({subject:z.string().trim().min(3).max(150),description:z.string().trim().min(10).max(4000)}).strict();
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){
 const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();if(!user)return NextResponse.json({error:"Sign in first."},{status:401});
 const {id}=await params;const {data:project}=await supabase.from("projects").select("id").eq("id",id).eq("client_id",user.id).maybeSingle();if(!project)return NextResponse.json({error:"Project not found."},{status:404});
 let body:unknown;try{body=await request.json()}catch{return NextResponse.json({error:"Invalid request."},{status:400})}
 const parsed=schema.safeParse(body);if(!parsed.success)return NextResponse.json({error:"Add a subject and describe the issue."},{status:400});
 const {error}=await supabase.from("project_complaints").insert({project_id:id,client_id:user.id,subject:parsed.data.subject,description:parsed.data.description});
 if(error)return NextResponse.json({error:"Could not submit your complaint."},{status:500});
 return NextResponse.json({ok:true,message:"Your complaint has been received."},{status:201});
}
