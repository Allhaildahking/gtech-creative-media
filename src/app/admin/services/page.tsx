import Link from "next/link";
import { redirect } from "next/navigation";
import { getAdminContext } from "@/lib/auth/management";
import ServicePriceForm from "./service-price-form";
import ServiceDurationForm from "./service-duration-form";
import RequirementForm from "./requirement-form";
import ServiceVisibility from "./service-visibility";
import AddonManager from "./addon-manager";

export const dynamic = "force-dynamic";

export default async function ServicesAdminPage() {
  const context = await getAdminContext();
  if (!context) redirect("/admin");
  const [{ data: services },{data:requirements},{data:addons}] = await Promise.all([
    context.supabase.from("services").select("id,name,slug,starting_price_ngn,is_published,default_duration_minutes,duration_is_configured,service_packages(id,name,price_ngn,is_starting_price,is_active,inclusions)").order("name"),
    context.supabase.from("service_resource_requirements").select("id,service_id,resource_kind,skill,quantity,is_required"),
    context.supabase.from("service_addons").select("id,service_id,name,description,price_ngn,is_active").order("name")
  ]);
  return <main className="shell" style={{minHeight:"100vh",padding:"30px 0 80px"}}><div className="container">
    <Link href="/admin" className="gold" style={{fontSize:12}}>← Management</Link>
    <h1 style={{fontSize:44,margin:"26px 0 8px"}}>Services & pricing</h1>
    <p style={{color:"var(--muted)",lineHeight:1.7}}>Golden&apos;s approved starting prices are loaded. Prices can be changed here; durations and resource requirements remain management configuration.</p>
    <div style={{display:"grid",gap:16,marginTop:28}}>{(services??[]).map(service=><section key={service.id} className="glass" style={{padding:22,borderRadius:18}}>
      <div style={{display:"flex",justifyContent:"space-between",gap:12,flexWrap:"wrap"}}><div><h2 style={{margin:"0 0 5px",fontSize:21}}>{service.name}</h2><span style={{color:"var(--muted)",fontSize:12}}>{service.is_published?"Published":"Hidden"} · {service.duration_is_configured?"Duration configured":"Duration needs setup"}</span><ServiceDurationForm serviceId={service.id} duration={service.default_duration_minutes} configured={service.duration_is_configured}/><ServiceVisibility serviceId={service.id} published={service.is_published}/></div><span className="gold">From ₦{Number(service.starting_price_ngn).toLocaleString("en-NG")}</span></div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,220px),1fr))",gap:10,marginTop:18}}>{(service.service_packages??[]).map(pkg=><div key={pkg.id} style={{padding:14,border:"1px solid var(--line)",borderRadius:12}}><div style={{display:"flex",justifyContent:"space-between",gap:8}}><strong style={{fontSize:13}}>{pkg.name}</strong>{pkg.is_starting_price&&<span className="gold" style={{fontSize:10}}>FROM</span>}</div><p style={{margin:"8px 0 12px",fontSize:18}}>₦{Number(pkg.price_ngn).toLocaleString("en-NG")}{pkg.is_starting_price?"+":""}</p><ServicePriceForm packageId={pkg.id} price={Number(pkg.price_ngn)} starting={pkg.is_starting_price} inclusions={pkg.inclusions??[]} active={pkg.is_active}/></div>)}</div>
      <div style={{marginTop:16,paddingTop:14,borderTop:"1px solid var(--line)"}}><strong style={{fontSize:12}}>Required resources</strong>{(requirements??[]).filter(r=>r.service_id===service.id).map(r=><p key={r.id} style={{fontSize:11,color:"var(--muted)"}}>{r.quantity} × {r.resource_kind} · {r.skill}</p>)}</div>
    </section>)}</div>
    <div style={{marginTop:20}}><RequirementForm services={(services??[]).map(s=>({id:s.id,name:s.name}))}/></div>
    <AddonManager services={(services??[]).map(s=>({id:s.id,name:s.name}))} addons={addons??[]}/>
  </div></main>;
}
