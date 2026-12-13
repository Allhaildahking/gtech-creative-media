"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { neonAuthClient } from "@/lib/neon-auth/client";

export default function RegisterPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const { error } = await neonAuthClient.signUp.email({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        password,
      });
      if (error) throw error;

      // The auth trigger creates a client profile. Persist the contact phone
      // through an authenticated server endpoint, never from browser SQL.
      const profileResponse = await fetch("/api/account/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: phone.trim() }),
      });
      if (!profileResponse.ok) {
        throw new Error("Your account was created, but we couldn't save your phone number. Sign in and update your profile.");
      }
      setMessage("Account created. You can now sign in.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to create your account.");
    } finally {
      setBusy(false);
    }
  }

  return <main className="shell" style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24 }}>
    <section className="glass" style={{ width: "min(460px,100%)", borderRadius: 22, padding: 32 }}>
      <Link href="/" className="gold" style={{ fontSize: 12, letterSpacing: ".16em" }}>GTECH CREATIVE MEDIA</Link>
      <h1 style={{ fontSize: 36, margin: "28px 0 8px" }}>Create your account.</h1>
      <p style={{ color: "var(--muted)", lineHeight: 1.6 }}>Keep your bookings, payments and project updates in one place.</p>
      <form onSubmit={submit} style={{ display: "grid", gap: 13, marginTop: 24 }}>
        <label className="form-label">Full name<input required value={name} onChange={e => setName(e.target.value)} className="field" autoComplete="name" /></label>
        <label className="form-label">Email<input required type="email" value={email} onChange={e => setEmail(e.target.value)} className="field" autoComplete="email" /></label>
        <label className="form-label">Phone<input required type="tel" value={phone} onChange={e => setPhone(e.target.value)} className="field" autoComplete="tel" /></label>
        <label className="form-label">Password<input required type="password" minLength={8} value={password} onChange={e => setPassword(e.target.value)} className="field" autoComplete="new-password" /></label>
        {message && <p role="status" style={{ color: "var(--gold)", fontSize: 13 }}>{message}</p>}
        <button disabled={busy} className="primary" type="submit">{busy ? "Creating account…" : "Create account"}</button>
      </form>
      <p style={{ color: "var(--muted)", fontSize: 13, marginTop: 22 }}>Already registered? <Link className="gold" href="/login">Sign in</Link></p>
    </section>
  </main>;
}
