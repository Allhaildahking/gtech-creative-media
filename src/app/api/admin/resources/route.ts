import {NextResponse} from "next/server";
import {z} from "zod";
import {getAdminContext} from "@/lib/auth/management";
import {createAdminClient} from "@/lib/supabase/admin";
import type {User} from "@supabase/supabase-js";
const staffSchema=z.object({kind:z.literal("staff"),name:z.string().trim().min(2).max(100),email:z.string().trim().email(),phone:z.string().trim().min(7).max(24),title:z.string().trim().min(2).max(100),skills:z.array(z.string().trim().min(2).max(60)).min(1).max(20),bio:z.string().max(1000).default("")}).strict();
const equipmentSchema=z.object({kind:z.literal("equipment"),name:z.string().trim().min(2).max(100),description:z.string().max(1000).default(""),skills:z.array(z.string().trim().min(2).max(60)).max(20).default([])}).strict();
export async function POST(request:Request){
 const context=await getAdminContext();if(!context)return NextResponse.json({error:"Director/manager access required."},{status:403});
 let body:unknown;try{body=await request.json()}catch{return NextResponse.json({error:"Invalid request."},{status:400})}
 const kind=(body as {kind?:string})?.kind;
 const parsed=kind==="staff"?staffSchema.safeParse(body):equipmentSchema.safeParse(body);
 if(!parsed.success)return NextResponse.json({error:"Check the resource details and required skills."},{status:400});
 const admin=createAdminClient();
 if(parsed.data.kind==="equipment"){
  const {data,error}=await admin.from("resources").insert({kind:"equipment",name:parsed.data.name,description:parsed.data.description,metadata:{}}).select("id").single();
  if(error||!data)return NextResponse.json({error:"Could not create equipment resource."},{status:500});
  if(parsed.data.skills.length)await admin.from("resource_skills").insert(parsed.data.skills.map(skill=>({resource_id:data.id,skill})));
  await admin.from("audit_log").insert({actor_id:context.user.id,action:"resource.equipment_created",entity_type:"resource",entity_id:data.id,after_data:{name:parsed.data.name,skills:parsed.data.skills}});
  return NextResponse.json({ok:true,resourceId:data.id});
 }

 const email=parsed.data.email.toLowerCase();
 let invitedUser:User|null=null;
 const {data:list}=await admin.auth.admin.listUsers({page:1,perPage:1000});
 invitedUser=list.users.find(u=>u.email?.toLowerCase()===email)??null;
 if(!invitedUser){
  const {data,error}=await admin.auth.admin.inviteUserByEmail(email,{data:{full_name:parsed.data.name,phone:parsed.data.phone}});
  if(error||!data.user)return NextResponse.json({error:error?.message||"Could not invite staff member. Check Supabase email settings."},{status:502});
  invitedUser=data.user;
 }
 const userId=invitedUser.id as string;
 const {error:profileError}=await admin.from("profiles").update({full_name:parsed.data.name,phone:parsed.data.phone,role:"staff"}).eq("id",userId);
 if(profileError)return NextResponse.json({error:"Staff user exists, but role setup failed. Contact technical support."},{status:500});
 const {data:resource,error:resourceError}=await admin.from("resources").insert({kind:"staff",name:parsed.data.name,description:parsed.data.title,metadata:{staff_user_id:userId}}).select("id").single();
 if(resourceError||!resource)return NextResponse.json({error:"Could not create staff resource."},{status:500});
 const {error:staffError}=await admin.from("staff_profiles").upsert({user_id:userId,title:parsed.data.title,bio:parsed.data.bio,is_active:true,resource_id:resource.id},{onConflict:"user_id"});
 if(staffError){await admin.from("resources").delete().eq("id",resource.id);return NextResponse.json({error:"Could not create staff profile."},{status:500});}
 await admin.from("staff_skills").delete().eq("staff_user_id",userId);
 const {error:skillsError}=await admin.from("staff_skills").insert(parsed.data.skills.map(skill=>({staff_user_id:userId,skill})));
 if(skillsError)return NextResponse.json({error:"Staff profile created, but skills need to be saved again."},{status:500});
 await admin.from("audit_log").insert({actor_id:context.user.id,action:"resource.staff_created",entity_type:"resource",entity_id:resource.id,after_data:{staff_user_id:userId,name:parsed.data.name,title:parsed.data.title,skills:parsed.data.skills}});
 return NextResponse.json({ok:true,resourceId:resource.id,staffUserId:userId});
}
