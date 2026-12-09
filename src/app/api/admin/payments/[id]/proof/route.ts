import { NextResponse } from "next/server";
import { getManagementContext } from "@/lib/auth/management";
import { createAdminClient } from "@/lib/supabase/admin";
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}){
 const context=await getManagementContext();if(!context)return NextResponse.json({error:"Management access required."},{status:403});
 const {id}=await params;const admin=createAdminClient();
 const {data:payment}=await admin.from("payment_transactions").select("proof_object_key").eq("id",id).maybeSingle();
 if(!payment?.proof_object_key)return NextResponse.json({error:"No proof file is attached."},{status:404});
 const {data,error}=await admin.storage.from("payment-proofs").createSignedUrl(payment.proof_object_key,120);
 if(error||!data?.signedUrl)return NextResponse.json({error:"Could not open proof file."},{status:503});
 return NextResponse.redirect(data.signedUrl);
}
