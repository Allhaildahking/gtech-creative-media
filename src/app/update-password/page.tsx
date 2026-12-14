import { Suspense } from "react";
import UpdatePasswordForm from "./update-password-form";

export default function UpdatePasswordPage() {
  return <Suspense fallback={<main className="shell" style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>Loading password reset…</main>}>
    <UpdatePasswordForm />
  </Suspense>;
}
