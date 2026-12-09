import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import PaymentProofForm from "./payment-proof-form";
import AccountClaimForm from "./account-claim-form";

export default async function AccountPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: projects } = await supabase
    .from("projects")
    .select("id, project_ref, title, status, created_at, client_email, client_phone")
    .eq("client_id", user.id)
    .order("created_at", { ascending: false });

  const projectIds = (projects ?? []).map(project => project.id);
  const invoicesResult = projectIds.length
    ? await supabase.from("invoices").select("id,invoice_number,project_id,total_ngn,deposit_required_ngn,status,due_at").in("project_id",projectIds).order("created_at",{ascending:false})
    : null;
  const waitlistResult = projectIds.length
    ? await supabase.from("booking_waitlist").select("project_id,status,notified_at").in("project_id",projectIds)
    : null;
  const receiptsResult = projectIds.length
    ? await supabase.from("payment_receipts").select("id,receipt_number,project_id,amount_ngn,issued_at").in("project_id",projectIds).order("issued_at",{ascending:false})
    : null;
  const invoices=invoicesResult?.data??[];
  const waitlist=waitlistResult?.data??[];
  const receipts=receiptsResult?.data??[];
  const waitlistMap=new Map(waitlist.map(item=>[item.project_id,item]));

  return <main className="shell" style={{ minHeight: "100vh", padding: "32px 0 80px" }}>
    <div className="container">
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16 }}>
        <Link href="/" className="gold" style={{ letterSpacing: ".16em", fontSize: 12 }}>GTECH CREATIVE MEDIA</Link>
        <form action="/auth/signout" method="post"><button className="quiet" type="submit">Sign out</button></form>
      </header>
      <section style={{ paddingBlock: 70 }}>
        <p className="gold" style={{ fontSize: 11, letterSpacing: ".2em" }}>CLIENT SPACE</p>
        <h1 style={{ fontSize: "clamp(36px,6vw,64px)", margin: "12px 0" }}>Good to see you{user.user_metadata?.full_name ? `, ${user.user_metadata.full_name.split(" ")[0]}` : ""}.</h1>
        <p style={{ color: "var(--muted)" }}>Your projects, bookings and account updates.</p>
      </section>
      {!user.email && <AccountClaimForm initialEmail={projects?.[0]?.client_email ?? ""} initialName={user.user_metadata?.full_name ?? ""} initialPhone={user.user_metadata?.phone ?? projects?.[0]?.client_phone ?? ""}/>}
      <section className="glass" style={{ borderRadius: 20, padding: 24 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 16, alignItems: "center" }}>
          <h2 style={{ margin: 0 }}>Your projects</h2><span style={{ color: "var(--muted)", fontSize: 12 }}>{projects?.length ?? 0} total</span>
        </div>
        {!projects?.length ? <p style={{ color: "var(--muted)", paddingBlock: 26 }}>No projects yet. Start a conversation with the GTECH team to get things moving.</p> :
          <div style={{ display: "grid", gap: 10, marginTop: 22 }}>{projects.map(project => <Link href={"/account/projects/"+project.id} key={project.id} style={{ padding: 16, border: "1px solid var(--line)", borderRadius: 14, display: "flex", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}><div><strong>{project.title}</strong><p style={{ color: "var(--muted)", fontSize: 12, margin: "6px 0 0" }}>{project.project_ref}</p></div><div style={{display:"grid",gap:5,textAlign:"right"}}><span className="gold" style={{ fontSize: 12 }}>{project.status.replaceAll("_", " ")} →</span>{waitlistMap.get(project.id)&&<small style={{color:"var(--muted)"}}>Waitlist: {waitlistMap.get(project.id)?.status==="notified"?"availability update sent":"waiting for availability"}</small>}</div></Link>)}</div>}
      </section>
      <section className="glass" style={{ borderRadius: 20, padding: 24, marginTop: 18 }}>
        <h2 style={{ margin: 0 }}>Invoices & payments</h2>
        {!invoices?.length ? <p style={{ color: "var(--muted)", paddingBlock: 18 }}>Your invoices will appear here when GTECH issues them.</p> :
          <div style={{ display: "grid", gap: 14, marginTop: 18 }}>{invoices.map(invoice => <article key={invoice.id} style={{ padding: 16, border: "1px solid var(--line)", borderRadius: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}><strong>{invoice.invoice_number}</strong><span className="gold">{invoice.status}</span></div>
            <p style={{ color: "var(--muted)", fontSize: 13, margin: "8px 0" }}>Total ₦{Number(invoice.total_ngn).toLocaleString("en-NG")} · Deposit ₦{Number(invoice.deposit_required_ngn).toLocaleString("en-NG")}</p><p style={{fontSize:12,margin:"8px 0"}}><a className="gold" href={"/api/invoices/"+invoice.id} target="_blank" rel="noreferrer">View / print invoice ↗</a></p>{receipts.filter(receipt=>receipt.project_id===invoice.project_id).map(receipt=><p key={receipt.id} style={{fontSize:12,margin:"6px 0"}}><a className="gold" href={"/api/receipts/"+receipt.id} target="_blank" rel="noreferrer">Receipt {receipt.receipt_number} · ₦{Number(receipt.amount_ngn).toLocaleString("en-NG")} ↗</a></p>) }
            {!["paid","void","draft"].includes(invoice.status) && <PaymentProofForm invoiceId={invoice.id}/>}
          </article>)}</div>}
      </section>
    </div>
  </main>;
}
