"use client";

import { createAuthClient } from "@neon/auth/next";

// Neon Auth uses the same-origin /api/auth handler mounted by this application.
export const neonAuthClient = createAuthClient();
