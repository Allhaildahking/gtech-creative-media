"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { neonAuthClient } from "@/lib/neon-auth/client";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const { error } = await neonAuthClient.requestPasswordReset({
        email: email.trim().toLowerCase(),
        redirectTo: window.location.origin + "/update-password",
      });
      if (error) throw error;
      setMessage("If an account exists for that email, a password reset link has been sent.");
    } catch {
      // Avoid exposing whether an email address has an account.
      setMessage("If an account exists for that email, a password reset link has been sent.");
    } finally {
      setBusy(false);
    }
  }

  return <main className="shell" style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24 }}>
    <section className="glass" style={{ width: "min(440px,100%)", borderRadius: 22, padding: 32 }}>
      <Link href="/" className="gold" style={{ fontSize: 12, letterSpacing: ".16em" }}>GTECH CREATIVE MEDIA</Link>
      <h1 style={{ fontSize: 34, margin: "28px 0 8px" }}>Reset your password.</h1>
      <p style={{ color: "var(--muted)", lineHeight: 1.6 }}>Enter the email linked to your GTECH account. We&apos;ll send a secure reset link.</p>
      <form onSubmit={submit} style={{ display: "grid", gap: 14, marginTop: 24 }}>
        <label className="form-label">Email<input className="field" required type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} /></label>
        <button className="primary" disabled={busy}>{busy ? "Sending…" : "Send reset link"}</button>
        {message && <p role="status" style={{ fontSize: 13, color: "var(--gold)" }}>{message}</p>}
      </form>
      <p style={{ fontSize: 13, marginTop: 22 }}><Link href="/login" className="gold">Back to sign in</Link></p>
    </section>
  </main>;
}
