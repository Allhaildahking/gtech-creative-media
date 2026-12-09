import {NextResponse} from "next/server";
import {z} from "zod";
import {getManagementContext} from "@/lib/auth/management";
import {createAdminClient} from "@/lib/supabase/admin";
const schema=z.object({category:z.enum(["travel","equipment_rental","supplies","production","software","marketing","transport","other"]),description:z.string().trim().min(3).max(300),vendor:z.string().trim().max(150).nullable().optional(),amountNgn:z.number().finite().positive().max(100000000),projectId:z.string().uuid().nullable().optional(),incurredAt:z.string().datetime({offset:true}).optional()}).strict();
export async function POST(request:Request){
 const context=await getManagementContext();if(!context)return NextResponse.json({error:"Finance access required."},{status:403});
 let body:unknown;try{body=await request.json()}catch{return NextResponse.json({error:"Invalid expense."},{status:400})}
 const parsed=schema.safeParse(body);if(!parsed.success)return NextResponse.json({error:"Check the expense details and amount."},{status:400});
 const admin=createAdminClient();const {data,error}=await admin.from("business_expenses").insert({category:parsed.data.category,description:parsed.data.description,vendor:parsed.data.vendor??null,amount_ngn:parsed.data.amountNgn,project_id:parsed.data.projectId??null,incurred_at:parsed.data.incurredAt??new Date().toISOString(),recorded_by:context.user.id}).select("id").single();
 if(error||!data)return NextResponse.json({error:"Could not record expense."},{status:500});
 await admin.from("audit_log").insert({actor_id:context.user.id,action:"finance.expense_recorded",entity_type:"business_expense",entity_id:data.id,after_data:parsed.data});
 return NextResponse.json({ok:true,id:data.id},{status:201});
}
