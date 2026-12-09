import {NextResponse} from "next/server";
import {z} from "zod";
import {createAdminClient} from "@/lib/supabase/admin";
import {createClient} from "@/lib/supabase/server";

const schema=z.object({
 date:z.string().regex(/^\\d{4}-\\d{2}-\\d{2}$/),
 durationMinutes:z.number().int().min(15).max(1440),
 items:z.array(z.object({
  serviceId:z.string().uuid(),
  quantity:z.number().int().min(1).max(100),
 }).strict()).min(1).max(10),
}).strict();

export async function POST(request:Request){
 const session=await createClient();
 const {data:{user}}=await session.auth.getUser();
 if(!user)return NextResponse.json({error:"Start a guest session or sign in to check availability."},{status:401});
 let body:unknown;
 try{body=await request.json();}catch{return NextResponse.json({error:"Invalid availability request."},{status:400});}
 const parsed=schema.safeParse(body);
 if(!parsed.success)return NextResponse.json({error:"Choose valid services, quantities and a date."},{status:400});
 const {data,error}=await createAdminClient().rpc("preview_booking_slots",{
  p_items:parsed.data.items,
  p_date:parsed.data.date,
  p_duration_minutes:parsed.data.durationMinutes,
  p_slot_interval_minutes:30,
  p_open_time:"08:00",
  p_close_time:"20:00",
 });
 if(error)return NextResponse.json({error:"Availability could not be checked right now. You can still submit your preferred time for manual review."},{status:503});
 return NextResponse.json(data);
}
