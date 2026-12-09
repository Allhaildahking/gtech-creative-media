import {NextResponse} from "next/server";
import {z} from "zod";
import {createClient} from "@/lib/supabase/server";
const schema=z.object({type:z.enum(["cancellation","reschedule"]),reason:z.string().trim().min(5).max(2000),startsAt:z.string().datetime({offset:true}).optional(),endsAt:z.string().datetime({offset:true}).optional()}).strict();
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){
 const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();if(!user)return NextResponse.json({error:"Sign in first."},{status:401});
 const {id}=await params;const {data:project}=await supabase.from("projects").select("id").eq("id",id).eq("client_id",user.id).maybeSingle();if(!project)return NextResponse.json({error:"Project not found."},{status:404});
 let body:unknown;try{body=await request.json()}catch{return NextResponse.json({error:"Invalid request."},{status:400})}
 const parsed=schema.safeParse(body);if(!parsed.success)return NextResponse.json({error:"Provide a reason and valid dates for a reschedule."},{status:400});
 if(parsed.data.type==="reschedule"&&(!parsed.data.startsAt||!parsed.data.endsAt||new Date(parsed.data.endsAt)<=new Date(parsed.data.startsAt)))return NextResponse.json({error:"A valid new start and end time are required."},{status:400});
 const {error}=await supabase.from("client_change_requests").insert({project_id:id,client_id:user.id,request_type:parsed.data.type,reason:parsed.data.reason,requested_starts_at:parsed.data.startsAt??null,requested_ends_at:parsed.data.endsAt??null});
 if(error)return NextResponse.json({error:"Could not submit your request."},{status:500});
 return NextResponse.json({ok:true,message:"Your request has been sent to GTECH for review."},{status:201});
}
