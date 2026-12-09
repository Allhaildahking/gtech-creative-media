import { createBrowserClient } from "@supabase/ssr";

export function createClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    // Client components are prerendered during production builds. Use inert
    // build-only values so the build can complete without production credentials;
    // runtime requests still fail until the real public Supabase settings exist.
    if (process.env.NEXT_PHASE === "phase-production-build") {
      return createBrowserClient("http://127.0.0.1:54321", "build-only-placeholder-key");
    }
    throw new Error("Supabase public environment variables are missing.");
  }
  return createBrowserClient(url, key);
}
