import {NextResponse} from "next/server";
import {z} from "zod";
import {createClient} from "@/lib/supabase/server";
const schema=z.object({rating:z.number().int().min(1).max(5),reviewText:z.string().trim().max(2000).default("")}).strict();
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){
 const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();if(!user)return NextResponse.json({error:"Sign in first."},{status:401});
 const {id}=await params;const {data:project}=await supabase.from("projects").select("id,status").eq("id",id).eq("client_id",user.id).maybeSingle();
 if(!project||project.status!=="completed")return NextResponse.json({error:"Reviews are available after project completion."},{status:409});
 let body:unknown;try{body=await request.json()}catch{return NextResponse.json({error:"Invalid request."},{status:400})}
 const parsed=schema.safeParse(body);if(!parsed.success)return NextResponse.json({error:"Choose a rating from 1 to 5."},{status:400});
 const {error}=await supabase.from("client_reviews").insert({project_id:id,client_id:user.id,rating:parsed.data.rating,review_text:parsed.data.reviewText});
 if(error)return NextResponse.json({error:"A review may already exist for this project."},{status:409});
 return NextResponse.json({ok:true,message:"Thank you. Your review has been sent for moderation."},{status:201});
}
