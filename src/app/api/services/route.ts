import {NextResponse} from "next/server";
import {query} from "@/lib/db/pool";

export async function GET(){
 try{
  const [services,packages]=await Promise.all([
   query<{id:string;name:string;description:string;starting_price_ngn:string;default_duration_minutes:number;duration_is_configured:boolean}>(
    "select id,name,description,starting_price_ngn,default_duration_minutes,duration_is_configured from public.services where is_published=true order by name"),
   query<{id:string;service_id:string;name:string;price_ngn:string;is_starting_price:boolean;duration_minutes:number|null}>(
    "select id,service_id,name,price_ngn,is_starting_price,duration_minutes from public.service_packages where is_active=true order by name")
  ]);
  return NextResponse.json({services:services.rows.map(service=>({...service,starting_price_ngng:undefined,starting_price_ngn:Number(service.starting_price_ngn),service_packages:packages.rows.filter(pkg=>pkg.service_id===service.id).map(pkg=>({...pkg,price_ngn:Number(pkg.price_ngn)}))}))},{headers:{"Cache-Control":"public,max-age=60,stale-while-revalidate=300"}});
 }catch{return NextResponse.json({error:"Service catalogue is temporarily unavailable."},{status:503});}
}
