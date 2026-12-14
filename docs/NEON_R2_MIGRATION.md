# Neon + Cloudflare R2 migration

**Status:** Core migration implemented on the isolated branch; Render preview is waiting for secret configuration and live acceptance  
**Target:** Neon PostgreSQL + Neon Auth (Better Auth) + private Cloudflare R2  
**Application:** Next.js 15 App Router, Node.js runtime on Render  
**Production data:** None migrated; keep the current Supabase-backed main branch unchanged until acceptance tests pass.

## Why this is a staged migration

The existing application is tightly coupled to Supabase in three separate ways:

1. Auth/session calls use `@supabase/ssr` and `@supabase/supabase-js`.
2. Database reads and writes use the Supabase PostgREST query builder and depend on Supabase RLS.
3. Media operations use Supabase Storage APIs and bucket policies.

Changing environment variables or pointing the existing migrations at Neon will not work. Neon Auth is Better Auth, and plain Neon PostgreSQL does not provide Supabase PostgREST or Supabase Storage.

## Target architecture

| Concern | Target | Boundary |
|---|---|---|
| Identity and sessions | Neon Auth using the maintained `@neon/auth` package | Browser client, Next.js server adapter, auth route handler |
| Application database | Neon PostgreSQL 17 | Server-only repository layer using parameterized SQL |
| Authorization | Explicit server-side permission checks plus PostgreSQL grants and constraints | Every route/action checks actor, ownership, role and resource scope |
| Private media | Cloudflare R2, private bucket | Server-only S3-compatible client; short-lived signed URLs after authorization |
| Hosting | Render Node.js web service | No production service until migration and secret configuration are ready |
| Email | Neon Auth shared sender for development; verified sender/SMTP decision before production | Do not assume shared sender is production-ready |
| Payments | Existing payment provider integration remains disabled until credentials and webhook verification are configured | Never treat browser redirects or uploaded proof as verified payment |

## Non-negotiable migration rules

- Do not modify `main` during the migration.
- Do not apply the 34 Supabase migrations directly to Neon. They contain Supabase-only roles, `auth.uid()`, `auth.users`, storage tables/policies and helper functions.
- Preserve existing booking invariants: Africa/Lagos business date, 15-minute atomic holds, resource-aware concurrency, management approval, verified 60% deposit, immutable payment events and admin audit.
- Keep all database and R2 credentials server-side. Never expose connection strings, access keys, secrets, or signed URLs in logs.
- Never trust client-provided user IDs, roles, booking status, payment status, object keys or storage paths.
- Do not create a public R2 bucket or enable public object access.
- Do not remove the old Supabase implementation until every replacement route and regression test is passing.
- Avoid destructive SQL and do not seed or create a real admin identity without an explicitly confirmed owner email.

## Implementation sequence

### Phase 0 — baseline and isolation
- Create a dedicated migration branch.
- Capture the current app routes, schema, auth assumptions, storage assumptions and CI baseline.
- Keep `main` and its existing CI/deploy behavior untouched.
- Add a migration decision record and a separate Neon environment template.

### Phase 1 — auth foundation
- Add the maintained `@neon/auth` Next.js integration, not the deprecated `@neondatabase/auth` package.
- Add a server auth instance, browser auth client and `/api/auth/[...path]` handler.
- Add session refresh/protection middleware using the supported Neon Auth adapter.
- Migrate sign-in, registration, sign-out and password recovery.
- Add a trusted identity-to-application-profile mapping. Auth user IDs are identity keys, not permission claims.
- Rebuild management/staff/client authorization from server-managed database records.
- Verify email/password lifecycle, session refresh, sign-out, expired session and cross-account isolation.

### Phase 2 — PostgreSQL access and schema
- Add a server-only pooled PostgreSQL client using parameterized queries.
- Build typed repository modules by domain; do not recreate a broad Supabase client shim.
- Translate schema into ordered, repeatable SQL migrations. Keep Neon Auth-owned `neon_auth` tables separate from application tables.
- Replace Supabase RLS assumptions with explicit ownership/role checks in every server entry point, narrow database grants, foreign keys, check constraints and transaction boundaries.
- Add database tests for ownership, role boundaries, race conditions, ledger immutability and Africa/Lagos date handling.
- Port domain modules incrementally: profiles/roles, catalogue, bookings/resources, projects, invoices/payments, tasks/support, galleries/media, notifications/audit.

### Phase 3 — R2 media
- Add an S3-compatible server-only R2 client.
- Store only opaque object keys and metadata in PostgreSQL.
- Validate content type, size, project ownership and upload authorization before issuing upload URLs.
- Authorize every preview/download request on the server; issue short-lived signed URLs only after checking gallery/project access and outstanding balance.
- Keep private originals, previews and public portfolio assets logically separated.
- Test upload, abort, replacement, preview, ZIP/download, expired link, revoked access and cross-client denial.

### Phase 4 — application cutover
- Replace all imports from `@/lib/supabase`; no Supabase auth, database or storage calls may remain in active app paths.
- Migrate every API route and server component to the new domain/repository layer.
- Remove Supabase packages and legacy files only after a repository-wide search and passing regression suite.
- Update docs, environment templates and CI to validate the new stack.

### Phase 5 — deployment acceptance
- Configure Render environment variables without printing their values.
- Deploy only the migration branch to a separate service after build and migration checks pass.
- Run a complete lifecycle: register, verify/sign in, create project, request booking, create hold, expire/release hold, approve, record verified deposit, settle balance, upload private media, preview, download, revoke access and sign out.
- Run two-account ownership tests and concurrent booking/resource collision tests.
- Confirm backups/restore procedure, health checks, error monitoring and rollback.
- Only then propose merging and production cutover.

## Current implementation checkpoint

- The application schema is represented by migrations `0001`–`0007` and passes the clean PostgreSQL 17 migration/idempotency tests.
- Active application paths use Neon Auth and server-side PostgreSQL; Supabase runtime packages/adapters have been removed.
- Private R2 gallery, preview, payment-proof and final-delivery paths are implemented with ownership and payment checks.
- Preview branch: `gtech-preview-20261213`. Runtime role `gtech_app` is scoped to read/write access on the `gtech` database and `public` schema; owner role `gtech_owner` is reserved for migrations.
- Render free preview service exists in Frankfurt with auto-deploy disabled. The production build succeeded; the first start attempt stopped because database secrets were not yet configured. No application migrations have been applied to the preview branch.
- Neon Auth allows the preview origin; R2 CORS allows only the preview origin and localhost. R2 access keys still need to be entered in Render.

## Environment variable contract

The migration environment will use these names (values belong only in the hosting provider's secret store):

- `DATABASE_URL` — Neon connection string for the restricted `gtech_app` runtime role. The application uses this URL only.
- `MIGRATIONS_DATABASE_URL` — Neon owner connection string used only by `npm run db:migrate`. The Render start command removes this variable from the application process after migrations complete.
- `NEON_AUTH_BASE_URL` — Neon Auth base URL.
- `NEON_AUTH_COOKIE_SECRET` — random secret of at least 32 bytes for signed session cache cookies.
- `NEXT_PUBLIC_SITE_URL` — canonical site origin.
- `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_ENDPOINT` — server-only R2 credentials/configuration.
- Existing email, cron and payment variables remain separate and must be configured only when their features are enabled.

Never use a `NEXT_PUBLIC_` prefix for database, auth-cookie, R2, email, payment or cron secrets.

## Exit criteria

The migration is not complete until all of the following are true:

- No active Supabase runtime dependency remains.
- CI installs from the committed lockfile and passes lint, typecheck, build and migration tests.
- All protected routes enforce authenticated identity, profile ownership and role authorization server-side.
- Neon schema can be created from an empty database by the committed migration runner.
- Booking holds and resource allocations are race-safe under concurrent requests.
- Payment ledger and audit history are immutable through normal application paths.
- R2 is private and cross-client media access is denied.
- Auth, booking, payment and media lifecycle tests pass on the deployed preview.
- Rollback and backup restoration have been exercised.
