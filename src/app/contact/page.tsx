"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";

const serviceOptions = ["Photography","Wedding photography / videography","Birthday / celebration coverage","Corporate event coverage","Brand / product photography","Outdoor photography","Videography / cinematography","Content creation","Graphic design / branding","Multiple services","Not sure yet"];

export default function ContactPage() {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState("");
  const [success, setSuccess] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setBusy(true); setResult(""); setSuccess(false);
    const form = new FormData(event.currentTarget);
    const payload = {
      fullName: String(form.get("fullName") || ""),
      email: String(form.get("email") || ""),
      phone: String(form.get("phone") || ""),
      serviceInterest: String(form.get("serviceInterest") || ""),
      preferredDate: String(form.get("preferredDate") || "") || null,
      message: String(form.get("message") || ""),
      marketingOptIn: form.get("marketingOptIn") === "on",
      website: String(form.get("website") || ""),
    };
    try {
      const response = await fetch("/api/enquiries", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to send your enquiry.");
      setSuccess(true);
      setResult(data.message || "Your enquiry has been received.");
      formElement.reset();
    } catch (error) {
      setResult(error instanceof Error ? error.message : "Unable to send your enquiry.");
    } finally { setBusy(false); }
  }

  return <main className="shell" style={{ minHeight: "100vh", padding: "30px 0 80px" }}>
    <div className="container">
      <Link href="/" className="gold" style={{ fontSize: 12, letterSpacing: ".16em" }}>GTECH CREATIVE MEDIA</Link>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, .85fr) minmax(0, 1.15fr)", gap: 48, alignItems: "start", paddingTop: 70 }}>
        <section>
          <p className="gold" style={{ fontSize: 11, letterSpacing: ".2em" }}>LET&apos;S MAKE SOMETHING MATTER</p>
          <h1 style={{ fontSize: "clamp(42px,7vw,76px)", lineHeight: 1, letterSpacing: "-.055em", margin: "18px 0" }}>Tell us what<br/>you&apos;re imagining.</h1>
          <p style={{ color: "var(--muted)", lineHeight: 1.8, maxWidth: 420 }}>Share a few details about your event, brand or creative project. The team will review your brief and follow up with the next steps.</p>
          <div className="glass" style={{ borderRadius: 16, padding: 20, marginTop: 32 }}>
            <p style={{ margin: 0, fontSize: 13 }}>Talk to GTECH directly</p><p style={{ color: "var(--muted)", fontSize: 13, lineHeight: 1.7 }}>WhatsApp: +234 916 507 9930</p><a className="gold" href="https://wa.me/2349165079930" target="_blank" rel="noreferrer">Chat on WhatsApp ↗</a><p style={{ margin: "18px 0 0", fontSize: 13 }}>Prefer social?</p>
            <p style={{ color: "var(--muted)", fontSize: 13, lineHeight: 1.7 }}>Find GTECH on Instagram and TikTok for recent work and updates.</p>
            <a className="gold" href="https://www.instagram.com/gtech_creatives1/" target="_blank" rel="noreferrer">Instagram ↗</a>
            <span style={{ color: "var(--muted)", paddingInline: 12 }}>·</span>
            <a className="gold" href="https://www.tiktok.com/@gtechcreatives1" target="_blank" rel="noreferrer">TikTok ↗</a>
          </div>
        </section>
        <form className="glass" onSubmit={submit} style={{ borderRadius: 22, padding: "clamp(20px,4vw,34px)", display: "grid", gap: 16 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 12 }}>
            <label className="form-label">Full name<input className="field" name="fullName" required minLength={2} maxLength={100} autoComplete="name"/></label>
            <label className="form-label">Phone / WhatsApp<input className="field" name="phone" required type="tel" minLength={7} maxLength={24} autoComplete="tel"/></label>
          </div>
          <label className="form-label">Email address<input className="field" name="email" required type="email" autoComplete="email"/></label>
          <label className="form-label">What do you need?<select className="field" name="serviceInterest" required defaultValue=""><option value="" disabled>Select a service</option>{serviceOptions.map(item=><option key={item} value={item}>{item}</option>)}</select></label>
          <label className="form-label">Preferred date (optional)<input className="field" name="preferredDate" type="date" min={new Date().toISOString().slice(0,10)}/></label>
          <label className="form-label">Tell us about the project<textarea className="field" name="message" required minLength={15} maxLength={3000} rows={5} placeholder="Event type, location, date, what you have in mind…"/></label>
          <label style={{ display: "flex", gap: 9, alignItems: "start", color: "var(--muted)", fontSize: 12, lineHeight: 1.5 }}><input type="checkbox" name="marketingOptIn" style={{ marginTop: 2 }}/>I&apos;d like occasional creative updates and offers from GTECH. (Optional)</label>
          <div aria-hidden="true" style={{ position: "absolute", left: "-10000px" }}><label>Leave this field empty<input name="website" tabIndex={-1} autoComplete="off"/></label></div>
          {result && <p role="status" style={{ color: success ? "var(--gold)" : "#f2a3a3", fontSize: 13 }}>{result}</p>}
          <button className="primary" type="submit" disabled={busy}>{busy ? "Sending…" : "Send project enquiry"}</button>
          <p style={{ color: "var(--muted)", fontSize: 11, lineHeight: 1.6, margin: 0 }}>Submitting this form allows GTECH to contact you about this enquiry. Marketing updates are optional and separately selected.</p>
        </form>
      </div>
    </div>
    <style jsx>{`@media(max-width:760px){.container>div{grid-template-columns:1fr!important;gap:28px!important;padding-top:42px!important}}@media(max-width:480px){form>div:first-of-type{grid-template-columns:1fr!important}}`}</style>
  </main>;
}
