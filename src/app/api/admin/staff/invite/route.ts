import {NextResponse} from "next/server";
import {z} from "zod";
import {getAdminContext} from "@/lib/auth/management";
import {createAdminClient} from "@/lib/supabase/admin";

const schema=z.object({
 fullName:z.string().trim().min(2).max(100),
 email:z.string().trim().email().max(254),
 phone:z.string().trim().min(7).max(24),
 title:z.string().trim().min(2).max(80),
 skills:z.array(z.string().trim().min(2).max(60)).max(12).default([]),
}).strict();

export async function POST(request:Request){
 const context=await getAdminContext();if(!context)return NextResponse.json({error:"Director/manager access required."},{status:403});
 let body:unknown;try{body=await request.json();}catch{return NextResponse.json({error:"Invalid staff invitation."},{status:400});}
 const parsed=schema.safeParse(body);if(!parsed.success)return NextResponse.json({error:"Check the staff name, email, phone, role and skills."},{status:400});
 const input=parsed.data;const admin=createAdminClient();
 const siteUrl=process.env.NEXT_PUBLIC_SITE_URL;
 const {data:invited,error:inviteError}=await admin.auth.admin.inviteUserByEmail(input.email.toLowerCase(),{
  data:{full_name:input.fullName,phone:input.phone},
  ...(siteUrl?{redirectTo:siteUrl.replace(/\/$/,"")+"/login"}:{}),
 });
 if(inviteError||!invited.user)return NextResponse.json({error:inviteError?.message||"Could not send staff invitation."},{status:409});
 const userId=invited.user.id;
 const {error:profileError}=await admin.from("profiles").upsert({id:userId,full_name:input.fullName,phone:input.phone,role:"staff"});
 if(profileError){await admin.auth.admin.deleteUser(userId);return NextResponse.json({error:"Could not create the staff profile."},{status:500});}
 const {data:resource,error:resourceError}=await admin.from("resources").insert({kind:"staff",name:input.fullName,description:input.title,is_active:true}).select("id").single();
 if(resourceError||!resource){await admin.auth.admin.deleteUser(userId);return NextResponse.json({error:"Could not create the staff scheduling resource."},{status:500});}
 const {error:staffError}=await admin.from("staff_profiles").insert({user_id:userId,title:input.title,is_active:true,resource_id:resource.id});
 if(staffError){await admin.from("resources").delete().eq("id",resource.id);await admin.auth.admin.deleteUser(userId);return NextResponse.json({error:"Could not create the staff directory record."},{status:500});}
 const skills=[...new Set(input.skills.map(skill=>skill.toLowerCase()))];
 if(skills.length){
  const {error:skillError}=await admin.from("staff_skills").insert(skills.map(skill=>({staff_user_id:userId,skill})));
  if(skillError){await admin.from("staff_profiles").delete().eq("user_id",userId);await admin.from("resources").delete().eq("id",resource.id);await admin.auth.admin.deleteUser(userId);return NextResponse.json({error:"Could not save the staff skills."},{status:500});}
 }
 await admin.from("audit_log").insert({actor_id:context.user.id,action:"staff.invited",entity_type:"profile",entity_id:userId,after_data:{full_name:input.fullName,title:input.title,skills}});
 return NextResponse.json({ok:true,userId,message:"Invitation sent. The staff member can finish setting up their account from the email."},{status:201});
}
