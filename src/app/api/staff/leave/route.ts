import {NextResponse} from "next/server";
import {z} from "zod";
import {createClient} from "@/lib/supabase/server";
const schema=z.object({startsAt:z.string().datetime({offset:true}),endsAt:z.string().datetime({offset:true}),reason:z.string().trim().min(3).max(1000)}).strict();
export async function POST(request:Request){
 const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();if(!user)return NextResponse.json({error:"Sign in first."},{status:401});
 const {data:profile}=await supabase.from("profiles").select("role").eq("id",user.id).maybeSingle();if(profile?.role!=="staff")return NextResponse.json({error:"Staff access required."},{status:403});
 let body:unknown;try{body=await request.json()}catch{return NextResponse.json({error:"Invalid request."},{status:400})}
 const parsed=schema.safeParse(body);if(!parsed.success||new Date(parsed.data.endsAt)<=new Date(parsed.data.startsAt))return NextResponse.json({error:"Choose a valid leave period."},{status:400});
 const {error}=await supabase.from("staff_leave_requests").insert({staff_user_id:user.id,starts_at:parsed.data.startsAt,ends_at:parsed.data.endsAt,reason:parsed.data.reason});
 if(error)return NextResponse.json({error:"Could not submit leave request."},{status:500});
 return NextResponse.json({ok:true,message:"Leave request sent to management."},{status:201});
}
