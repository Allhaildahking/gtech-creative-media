import Image from "next/image";
import Link from "next/link";
import { query } from "@/lib/db/pool";
import { assertSafeObjectKey, createPrivateDownloadUrl } from "@/lib/storage/r2";

export const dynamic = "force-dynamic";

type PortfolioRow = {
  id: string; title: string; description: string; category: string;
  storage_path: string; media_type: "image" | "video"; alt_text: string;
};

export default async function PortfolioPage() {
  const result = await query<PortfolioRow>(
    `select id,title,description,category,storage_path,media_type,alt_text
       from public.portfolio_items
      where is_published=true
        and (source_type <> 'client_consent' or exists (
          select 1 from public.media_consents c
           where c.id=portfolio_items.consent_id
             and c.purpose='portfolio' and c.granted=true and c.withdrawn_at is null
        ))
      order by sort_order,created_at desc`,
  );
  const itemsWithUrls = await Promise.all(result.rows.map(async item => {
    try {
      assertSafeObjectKey(item.storage_path);
      const signed = await createPrivateDownloadUrl({
        key: item.storage_path,
        fileName: item.title,
        inline: true,
      });
      return { ...item, mediaUrl: signed.url };
    } catch {
      return { ...item, mediaUrl: null };
    }
  }));
  const visibleItems = itemsWithUrls.filter(item => item.mediaUrl);

  return <main className="shell" style={{ minHeight: "100vh", padding: "30px 0 80px" }}><div className="container">
    <Link href="/" className="gold" style={{ fontSize: 12, letterSpacing: ".16em" }}>GTECH CREATIVE MEDIA</Link>
    <section style={{ paddingBlock: 55 }}><p className="gold" style={{ fontSize: 11, letterSpacing: ".2em" }}>SELECTED WORK</p><h1 style={{ fontSize: "clamp(42px,7vw,76px)", lineHeight: 1, letterSpacing: "-.055em", margin: "15px 0" }}>Stories in every frame.</h1><p style={{ color: "var(--muted)", lineHeight: 1.7, maxWidth: 620 }}>A selection of GTECH&apos;s photography, film and creative work.</p></section>
    {!visibleItems.length ? <section className="glass" style={{ padding: 30, borderRadius: 18 }}><h2 style={{ marginTop: 0 }}>The gallery is being prepared.</h2><p style={{ color: "var(--muted)", lineHeight: 1.7 }}>GTECH&apos;s approved work will appear here soon.</p><Link href="/contact" className="gold">Start a project ↗</Link></section> : <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,280px),1fr))", gap: 14 }}>{visibleItems.map(item => <article key={item.id} className="glass" style={{ borderRadius: 16, overflow: "hidden" }}>
      {item.media_type === "video" ? <video controls preload="metadata" style={{ width: "100%", aspectRatio: "4/3", objectFit: "cover" }}><source src={item.mediaUrl!} /></video> : <Image src={item.mediaUrl!} alt={item.alt_text} width={900} height={700} unoptimized style={{ width: "100%", height: "auto", aspectRatio: "4/3", objectFit: "cover" }} />}
      <div style={{ padding: 16 }}><p className="gold" style={{ fontSize: 10, letterSpacing: ".15em", textTransform: "uppercase" }}>{item.category}</p><h2 style={{ fontSize: 18, margin: "6px 0" }}>{item.title}</h2>{item.description && <p style={{ fontSize: 13, color: "var(--muted)", lineHeight: 1.6 }}>{item.description}</p>}</div>
    </article>)}</div>}
  </div></main>;
}
