"use client";

import { createAuthClient } from "@neon/auth/next";

// Neon Auth browser client. Existing pages remain on Supabase until their
// database calls are migrated and the complete auth lifecycle is tested.
export const neonAuthClient = createAuthClient(
  process.env.NEXT_PUBLIC_NEON_AUTH_URL,
);
