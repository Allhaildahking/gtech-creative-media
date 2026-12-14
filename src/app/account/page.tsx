import Link from "next/link";
import { redirect } from "next/navigation";
import { getNeonAppContext } from "@/lib/auth/neon-context";
import { query } from "@/lib/db/pool";
import PaymentProofForm from "./payment-proof-form";

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const context = await getNeonAppContext();
  if (!context) redirect("/login");
  const projectsResult = await query<{id:string;project_ref:string;title:string;status:string;created_at:Date}>(
    "select id,project_ref,title,status,created_at from public.projects where client_id=$1 order by created_at desc",
    [context.user.id],
  );
  const projects = projectsResult.rows;
  const ids = projects.map((p) => p.id);
  const [invoices, waitlist, receipts] = ids.length ? await Promise.all([
    query<{id:string;invoice_number:string;project_id:string;total_ngn:string;deposit_required_ngn:string;status:string}>(
      "select id,invoice_number,project_id,total_ngn,deposit_required_ngn,status from public.invoices where project_id=any($1::uuid[]) order by created_at desc",[ids]),
    query<{project_id:string;status:string}>("select project_id,status from public.booking_waitlist where project_id=any($1::uuid[])",[ids]),
    query<{id:string;receipt_number:string;project_id:string;amount_ngn:string}>(
      "select id,receipt_number,project_id,amount_ngn from public.payment_receipts where project_id=any($1::uuid[]) order by issued_at desc",[ids]),
  ]) : [{rows:[]},{rows:[]},{rows:[]}];
  const waitlistMap = new Map(waitlist.rows.map((x) => [x.project_id,x.status]));

  return <main className="shell" style={{minHeight:"100vh",padding:"32px 0 80px"}}><div className="container">
    <header style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:16}}>
      <Link href="/" className="gold" style={{letterSpacing:".16em",fontSize:12}}>GTECH CREATIVE MEDIA</Link>
      <form action="/auth/signout" method="post"><button className="quiet" type="submit">Sign out</button></form>
    </header>
    <section style={{paddingBlock:70}}><p className="gold" style={{fontSize:11,letterSpacing:".2em"}}>CLIENT SPACE</p>
      <h1 style={{fontSize:"clamp(36px,6vw,64px)",margin:"12px 0"}}>Good to see you{context.profile.full_name ? `, ${context.profile.full_name.split(" ")[0]}` : ""}.</h1>
      <p style={{color:"var(--muted)"}}>Your projects, bookings and account updates · {context.user.email}</p>
    </section>
    <section className="glass" style={{borderRadius:20,padding:24}}>
      <div style={{display:"flex",justifyContent:"space-between",gap:16,alignItems:"center"}}><h2 style={{margin:0}}>Your projects</h2><span style={{color:"var(--muted)",fontSize:12}}>{projects.length} total</span></div>
      {!projects.length?<p style={{color:"var(--muted)",paddingBlock:26}}>No projects yet. Start a conversation with the GTECH team to get things moving.</p>:
        <div style={{display:"grid",gap:10,marginTop:22}}>{projects.map((p)=><Link href={"/account/projects/"+p.id} key={p.id} style={{padding:16,border:"1px solid var(--line)",borderRadius:14,display:"flex",justifyContent:"space-between",gap:16,flexWrap:"wrap"}}>
          <div><strong>{p.title}</strong><p style={{color:"var(--muted)",fontSize:12,margin:"6px 0 0"}}>{p.project_ref}</p></div>
          <div style={{display:"grid",gap:5,textAlign:"right"}}><span className="gold" style={{fontSize:12}}>{p.status.replaceAll("_"," ")} →</span>{waitlistMap.has(p.id)&&<small style={{color:"var(--muted)"}}>Waitlist: {waitlistMap.get(p.id)==="notified"?"availability update sent":"waiting for availability"}</small>}</div>
        </Link>)}</div>}
    </section>
    <section className="glass" style={{borderRadius:20,padding:24,marginTop:18}}><h2 style={{margin:0}}>Invoices & payments</h2>
      {!invoices.rows.length?<p style={{color:"var(--muted)",paddingBlock:18}}>Your invoices will appear here when GTECH issues them.</p>:
        <div style={{display:"grid",gap:14,marginTop:18}}>{invoices.rows.map((invoice)=><article key={invoice.id} style={{padding:16,border:"1px solid var(--line)",borderRadius:14}}>
          <div style={{display:"flex",justifyContent:"space-between",gap:12,flexWrap:"wrap"}}><strong>{invoice.invoice_number}</strong><span className="gold">{invoice.status}</span></div>
          <p style={{color:"var(--muted)",fontSize:13,margin:"8px 0"}}>Total ₦{Number(invoice.total_ngn).toLocaleString("en-NG")} · Deposit ₦{Number(invoice.deposit_required_ngn).toLocaleString("en-NG")}</p>
          <p style={{fontSize:12}}><a className="gold" href={"/api/invoices/"+invoice.id} target="_blank" rel="noreferrer">View / print invoice ↗</a></p>
          {receipts.rows.filter((r)=>r.project_id===invoice.project_id).map((r)=><p key={r.id} style={{fontSize:12}}><a className="gold" href={"/api/receipts/"+r.id} target="_blank" rel="noreferrer">Receipt {r.receipt_number} · ₦{Number(r.amount_ngn).toLocaleString("en-NG")} ↗</a></p>)}
          {!["paid","void","draft"].includes(invoice.status)&&<PaymentProofForm invoiceId={invoice.id}/>}
        </article>)}</div>}
    </section>
  </div></main>;
}
