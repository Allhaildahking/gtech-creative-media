import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export default async function AccountPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: projects } = await supabase
    .from("projects")
    .select("id, project_ref, title, status, created_at")
    .eq("client_id", user.id)
    .order("created_at", { ascending: false });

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
      <section className="glass" style={{ borderRadius: 20, padding: 24 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 16, alignItems: "center" }}>
          <h2 style={{ margin: 0 }}>Your projects</h2><span style={{ color: "var(--muted)", fontSize: 12 }}>{projects?.length ?? 0} total</span>
        </div>
        {!projects?.length ? <p style={{ color: "var(--muted)", paddingBlock: 26 }}>No projects yet. Start a conversation with the GTECH team to get things moving.</p> :
          <div style={{ display: "grid", gap: 10, marginTop: 22 }}>{projects.map(project => <article key={project.id} style={{ padding: 16, border: "1px solid var(--line)", borderRadius: 14, display: "flex", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}><div><strong>{project.title}</strong><p style={{ color: "var(--muted)", fontSize: 12, margin: "6px 0 0" }}>{project.project_ref}</p></div><span className="gold" style={{ fontSize: 12 }}>{project.status.replaceAll("_", " ")}</span></article>)}</div>}
      </section>
    </div>
  </main>;
}
