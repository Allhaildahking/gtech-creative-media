import {NextResponse} from "next/server";
import {randomUUID} from "node:crypto";
import {z} from "zod";
import {getAdminContext} from "@/lib/auth/management";
import {createAdminClient} from "@/lib/supabase/admin";
const lineSchema=z.object({description:z.string().trim().min(2).max(200),quantity:z.number().int().min(1).max(100),unitPriceNgn:z.number().finite().min(0).max(100000000)}).strict();
const schema=z.object({
 lines:z.array(lineSchema).min(1).max(40),
 discountNgn:z.number().finite().min(0).default(0),
 taxNgn:z.number().finite().min(0).default(0),
 depositPercent:z.number().finite().min(1).max(100).default(60),
 terms:z.string().max(5000).default("A deposit of the stated percentage is required to confirm the booking. Final media is released after the full balance is paid."),
 expiresAt:z.string().datetime({offset:true}).nullable().optional(),
}).strict();
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){
 const context=await getAdminContext();if(!context)return NextResponse.json({error:"Director/manager access required."},{status:403});
 const {id}=await params;let body:unknown;try{body=await request.json()}catch{return NextResponse.json({error:"Invalid quote details."},{status:400})}
 const parsed=schema.safeParse(body);if(!parsed.success)return NextResponse.json({error:"Add at least one valid quote line and check the totals."},{status:400});
 const subtotal=parsed.data.lines.reduce((sum,line)=>sum+line.quantity*line.unitPriceNgn,0);
 if(parsed.data.discountNgn>subtotal)return NextResponse.json({error:"Discount cannot exceed the subtotal."},{status:400});
 const total=subtotal-parsed.data.discountNgn+parsed.data.taxNgn;
 if(total<=0)return NextResponse.json({error:"Quote total must be greater than zero."},{status:400});
 if(parsed.data.expiresAt&&new Date(parsed.data.expiresAt)<=new Date())return NextResponse.json({error:"Quote expiry must be in the future."},{status:400});
 const admin=createAdminClient();const {data:project}=await admin.from("projects").select("id,project_ref,client_email").eq("id",id).maybeSingle();if(!project)return NextResponse.json({error:"Project not found."},{status:404});
 const quoteNumber="Q-"+randomUUID().slice(0,8).toUpperCase();
 const {data:quote,error}=await admin.from("project_quotes").insert({
  project_id:id,quote_number:quoteNumber,status:"sent",currency:"NGN",subtotal_ngn:subtotal,
  discount_ngn:parsed.data.discountNgn,tax_ngn:parsed.data.taxNgn,total_ngn:total,
  deposit_percent:parsed.data.depositPercent,expires_at:parsed.data.expiresAt??new Date(Date.now()+7*86400000).toISOString(),
  terms_snapshot:parsed.data.terms,lines_snapshot:parsed.data.lines,created_by:context.user.id,
 }).select("id").single();
 if(error||!quote)return NextResponse.json({error:"Could not create quote."},{status:500});
 await admin.from("projects").update({status:"quoted"}).eq("id",id);
 if(project.client_email)await admin.from("notification_outbox").insert({recipient_email:project.client_email,template_key:"quote_sent",payload:{title:"GTECH has prepared your quote",message:"Quote "+quoteNumber+" for project "+project.project_ref+" is ready in your client space. Review and accept it to continue."}});
 await admin.from("audit_log").insert({actor_id:context.user.id,action:"project.quote_sent",entity_type:"project_quote",entity_id:quote.id,after_data:{quote_number:quoteNumber,total_ngn:total,deposit_percent:parsed.data.depositPercent}});
 return NextResponse.json({ok:true,quoteId:quote.id,quoteNumber,totalNgn:total},{status:201});
}
