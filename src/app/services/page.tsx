import Link from "next/link";
import { query } from "@/lib/db/pool";

export const dynamic = "force-dynamic";

type ServiceRow = {
  id: string; name: string; description: string; starting_price_ngn: string;
  packages: Array<{ id: string; name: string; price_ngn: string; is_starting_price: boolean; is_active: boolean }>;
  addons: Array<{ id: string; name: string; description: string; price_ngn: string }>;
};

export default async function ServicesPage() {
  const result = await query<ServiceRow>(
    `select s.id,s.name,s.description,s.starting_price_ngn,
            coalesce((select jsonb_agg(jsonb_build_object(
              'id',p.id,'name',p.name,'price_ngn',p.price_ngn,
              'is_starting_price',p.is_starting_price,'is_active',p.is_active
            ) order by p.created_at) from public.service_packages p where p.service_id=s.id),'[]'::jsonb) as packages,
            coalesce((select jsonb_agg(jsonb_build_object(
              'id',a.id,'name',a.name,'description',a.description,'price_ngn',a.price_ngn
            ) order by a.created_at) from public.service_addons a where a.service_id=s.id and a.is_active),'[]'::jsonb) as addons
       from public.services s
      where s.is_published=true
      order by s.name`,
  );
  const services = result.rows;

  return <main className="shell" style={{ minHeight: "100vh", padding: "30px 0 80px" }}><div className="container">
    <Link href="/" className="gold" style={{ fontSize: 12, letterSpacing: ".16em" }}>GTECH CREATIVE MEDIA</Link>
    <section style={{ paddingBlock: 55 }}><p className="gold" style={{ fontSize: 11, letterSpacing: ".2em" }}>SERVICES & PACKAGES</p><h1 style={{ fontSize: "clamp(42px,7vw,76px)", lineHeight: 1, letterSpacing: "-.055em", margin: "15px 0" }}>Good work.<br />Clear expectations.</h1><p style={{ color: "var(--muted)", lineHeight: 1.7, maxWidth: 620 }}>Explore GTECH&apos;s creative services and starting packages. Final quotes may vary with location, duration, crew, equipment, complexity and deliverables.</p></section>
    <div style={{ display: "grid", gap: 15 }}>{services.map(service => <section key={service.id} className="glass" style={{ padding: 22, borderRadius: 18 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 14, flexWrap: "wrap" }}><div><h2 style={{ margin: "0 0 8px", fontSize: 22 }}>{service.name}</h2><p style={{ color: "var(--muted)", fontSize: 13, lineHeight: 1.7, maxWidth: 650 }}>{service.description}</p></div><span className="gold" style={{ fontSize: 13 }}>{Number(service.starting_price_ngn)>0?`From ₦${Number(service.starting_price_ngn).toLocaleString("en-NG")}`:"Custom quote"}</span></div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))", gap: 10, marginTop: 18 }}>{(service.packages ?? []).filter(p => p.is_active).map(pkg => <div key={pkg.id} style={{ padding: 14, border: "1px solid var(--line)", borderRadius: 12 }}><strong style={{ fontSize: 13 }}>{pkg.name}</strong><p style={{ fontSize: 18, margin: "8px 0 0" }}>{Number(pkg.price_ngn)>0?`₦${Number(pkg.price_ngn).toLocaleString("en-NG")}${pkg.is_starting_price?"+":""}`:"Custom quote"}</p>{pkg.is_starting_price && <span style={{ fontSize: 10, color: "var(--muted)" }}>Final quote required</span>}</div>)}</div>
      {(service.addons ?? []).length > 0 && <div style={{ marginTop: 18, paddingTop: 14, borderTop: "1px solid var(--line)" }}><strong style={{ fontSize: 12 }}>Optional extras</strong><div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 8, marginTop: 10 }}>{service.addons.map(addon => <div key={addon.id} style={{ fontSize: 12, color: "var(--muted)" }}>{addon.name} · ₦{Number(addon.price_ngn).toLocaleString("en-NG")}</div>)}</div></div>}
    </section>)}</div>
    <div style={{ paddingBlock: 40, textAlign: "center" }}><Link href="/book" className="primary" style={{ display: "inline-block" }}>Request a booking</Link></div>
  </div></main>;
}
