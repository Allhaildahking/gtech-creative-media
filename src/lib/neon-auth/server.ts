import { createNeonAuth } from "@neon/auth/next/server";

const isProductionBuild = process.env.NEXT_PHASE === "phase-production-build";
const baseUrl =
  process.env.NEON_AUTH_BASE_URL ??
  (isProductionBuild ? "https://auth-build-placeholder.invalid" : undefined);
const cookieSecret =
  process.env.NEON_AUTH_COOKIE_SECRET ??
  (isProductionBuild ? "build-only-cookie-secret-not-for-runtime-000000000000" : undefined);

if (!baseUrl) {
  throw new Error("NEON_AUTH_BASE_URL is required before Neon Auth can handle requests.");
}
if (!cookieSecret || cookieSecret.length < 32) {
  throw new Error("NEON_AUTH_COOKIE_SECRET must contain at least 32 characters.");
}

// This server adapter is introduced alongside the existing Supabase auth layer.
// Route/page cutover happens only after the PostgreSQL repository layer is ready.
export const neonAuth = createNeonAuth({
  baseUrl,
  cookies: { secret: cookieSecret },
});
