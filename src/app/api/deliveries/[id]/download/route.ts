import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {createAdminClient} from "@/lib/supabase/admin";
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}){
 const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();if(!user)return NextResponse.json({error:"Sign in first."},{status:401});
 const {id}=await params;
 const {data:delivery}=await supabase.from("project_deliveries").select("id,project_id,storage_bucket,storage_prefix,download_enabled,expires_at").eq("id",id).maybeSingle();
 if(!delivery||!delivery.download_enabled||(delivery.expires_at&&new Date(delivery.expires_at)<=new Date()))return NextResponse.json({error:"This delivery is unavailable."},{status:404});
 const {data:project}=await supabase.from("projects").select("id").eq("id",delivery.project_id).eq("client_id",user.id).maybeSingle();
 if(!project)return NextResponse.json({error:"Delivery not found."},{status:404});
 const {data:unpaid}=await supabase.from("invoices").select("id").eq("project_id",delivery.project_id).not("status","in",'("paid","void")').limit(1);
 if(unpaid?.length)return NextResponse.json({error:"Settle the outstanding balance before downloading final media."},{status:403});
 const admin=createAdminClient();const {data,error}=await admin.storage.from(delivery.storage_bucket).createSignedUrl(delivery.storage_prefix,120);
 if(error||!data?.signedUrl)return NextResponse.json({error:"Could not generate a secure download link."},{status:503});
 return NextResponse.redirect(data.signedUrl);
}
