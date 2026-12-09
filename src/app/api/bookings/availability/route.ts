import {NextResponse} from "next/server";
import {z} from "zod";
import {createAdminClient} from "@/lib/supabase/admin";
import {createClient} from "@/lib/supabase/server";

const schema=z.object({
 date:z.string().regex(/^\\d{4}-\\d{2}-\\d{2}$/),
 items:z.array(z.object({
  serviceId:z.string().uuid(),
  packageId:z.string().uuid(),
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
 if(!parsed.success)return NextResponse.json({error:"Choose valid services, packages, quantities and a date."},{status:400});

 const admin=createAdminClient();
 const serviceIds=[...new Set(parsed.data.items.map(item=>item.serviceId))];
 const packageIds=[...new Set(parsed.data.items.map(item=>item.packageId))];
 const [{data:services,error:servicesError},{data:packages,error:packagesError}]=await Promise.all([
  admin.from("services").select("id,default_duration_minutes").in("id",serviceIds).eq("is_published",true),
  admin.from("service_packages").select("id,service_id,duration_minutes,is_active").in("id",packageIds).eq("is_active",true),
 ]);
 if(servicesError||packagesError)return NextResponse.json({error:"The service catalogue could not be checked."},{status:503});
 const serviceMap=new Map((services??[]).map(service=>[service.id,service]));
 const packageMap=new Map((packages??[]).map(pkg=>[pkg.id,pkg]));
 if(serviceMap.size!==serviceIds.length||packageMap.size!==packageIds.length||parsed.data.items.some(item=>packageMap.get(item.packageId)?.service_id!==item.serviceId))
  return NextResponse.json({error:"One of the selected packages is no longer available. Refresh the catalogue."},{status:409});
 const durationMinutes=Math.max(15,...parsed.data.items.map(item=>{
  const service=serviceMap.get(item.serviceId)!;
  const pkg=packageMap.get(item.packageId)!;
  return Number(pkg.duration_minutes??service.default_duration_minutes??60);
 }));

 const {data,error}=await admin.rpc("preview_booking_slots",{
  p_items:parsed.data.items.map(({serviceId,quantity})=>({serviceId,quantity})),
  p_date:parsed.data.date,
  p_duration_minutes:durationMinutes,
  p_slot_interval_minutes:30,
  p_open_time:"08:00",
  p_close_time:"20:00",
 });
 if(error)return NextResponse.json({error:"Availability could not be checked right now. You can still submit your preferred time for manual review."},{status:503});
 return NextResponse.json(data);
}
