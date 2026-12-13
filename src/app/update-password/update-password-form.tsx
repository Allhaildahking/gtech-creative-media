"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { neonAuthClient } from "@/lib/neon-auth/client";

export default function UpdatePasswordForm() {
  const searchParams = useSearchParams();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [done, setDone] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    if (password.length < 8) return setMessage("Use at least 8 characters.");
    if (password !== confirm) return setMessage("The passwords do not match.");
    const token = searchParams.get("token");
    if (!token) return setMessage("This reset link is invalid or has expired. Request a new one.");

    setBusy(true);
    try {
      const { error } = await neonAuthClient.resetPassword({ newPassword: password, token });
      if (error) throw error;
      setDone(true);
      setMessage("Your password has been updated.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not update your password.");
    } finally {
      setBusy(false);
    }
  }

  return <main className="shell" style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24 }}>
    <section className="glass" style={{ width: "min(440px,100%)", borderRadius: 22, padding: 32 }}>
      <Link href="/" className="gold" style={{ fontSize: 12, letterSpacing: ".16em" }}>GTECH CREATIVE MEDIA</Link>
      <h1 style={{ fontSize: 34, margin: "28px 0 8px" }}>Choose a new password.</h1>
      <p style={{ color: "var(--muted)", lineHeight: 1.6 }}>Use at least 8 characters. Your new password will secure access to your projects.</p>
      {!done && <form onSubmit={submit} style={{ display: "grid", gap: 14, marginTop: 24 }}>
        <label className="form-label">New password<input className="field" type="password" minLength={8} required autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} /></label>
        <label className="form-label">Confirm password<input className="field" type="password" minLength={8} required autoComplete="new-password" value={confirm} onChange={e => setConfirm(e.target.value)} /></label>
        <button className="primary" disabled={busy}>{busy ? "Updating…" : "Update password"}</button>
      </form>}
      {message && <p role="status" style={{ fontSize: 13, color: "var(--gold)", marginTop: 14 }}>{message}</p>}
      {done && <Link href="/login" className="gold">Continue to sign in</Link>}
    </section>
  </main>;
}
