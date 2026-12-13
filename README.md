# GTECH Creative Media Platform

A digital home and business operating platform for GTECH Creative Media. Stage 1 covers the public brand, client portal, bookings, finance, projects and studio operations. The creative community remains a later Stage 2 feature.

## Product scope

- Public experience: brand discovery, service catalogue, package pricing, portfolio, enquiries and guest booking requests.
- Client experience: verified accounts, quotes, invoices, payment evidence, project progress, consent, reviews and private delivery access.
- GTECH Studio: management of enquiries, bookings, quotes, payments, projects, staff tasks, resource availability, service catalogue, complaints and basic expenses.
- Stage 2: creative profiles, social feed, likes, comments, discovery, collaboration and community moderation.

## Visual direction

Cinematic dark foundations, white typography, restrained gold/yellow highlights, sparing red lighting accents and photography-led layouts. Mobile-first responsive design.

## Current migration status

The Neon/R2 migration is being developed on migration/neon-r2-foundation in draft PR #2. Main remains untouched.

Implemented on the migration branch:

- Next.js 16 App Router, React 19 and TypeScript.
- Neon Managed Auth with email/password, required OTP email verification, password recovery and server-side sessions.
- Neon PostgreSQL migrations for the profile bridge and 39 business tables covering services, packages, staff/resources, projects, scheduling, bookings, quotes, invoices, payment ledger, receipts, expenses, support, consent, portfolio and private deliveries.
- 19 transactional PostgreSQL functions for booking holds, resource availability, payment verification, receipts, notification dispatch and related operations.
- Server-only PostgreSQL pool, transaction helper and advisory-lock migration runner.
- Private Cloudflare R2 integration for project originals/previews, portfolio assets and payment evidence. Original delivery downloads are gated by ownership, admin release and full invoice settlement.
- Neon-backed API routes and management/client/staff screens.
- Guest booking requests without account creation; no slot is reserved and no payment is due until a verified account is matched and management converts the request.
- CI tests for migration idempotency, schema assertions, two client identities and concurrent overlapping resource allocations.

The earlier successful CI run verified the schema and app foundation. Subsequent UI/API changes are being re-tested on the current branch. This inventory is not a claim that all end-to-end acceptance tests or the Render preview have passed.

## Technical documentation

- Product brief: docs/PRODUCT_BRIEF.md
- Roadmap: docs/ROADMAP.md
- Architecture: docs/ARCHITECTURE.md
- Technical blueprint: docs/TECHNICAL_BLUEPRINT.md
- Database design: docs/DATABASE_DESIGN.md
- Stage 1 requirements audit: docs/STAGE_1_AUDIT.md
- Stage 1 implementation audit: docs/STAGE_1_IMPLEMENTATION_AUDIT.md
- Deployment runbook: docs/DEPLOYMENT_RUNBOOK.md

## Local development

Requirements: Node.js 22 recommended, npm and PostgreSQL 17 for local migration tests.

1. Install dependencies: npm install.
2. Copy .env.example to .env.local.
3. Configure DATABASE_URL, NEON_AUTH_BASE_URL and a 32+ character NEON_AUTH_COOKIE_SECRET.
4. Configure R2 and Resend variables only when testing those integrations.
5. Apply the application schema to a disposable local PostgreSQL database with npm run db:migrate.
6. Start Next.js with npm run dev.

The original 34 Supabase migrations remain in supabase/migrations as the source history for the deliberate Neon translation. The application runtime no longer depends on Supabase SDKs or Supabase Auth.

Quality commands:

- npm run typecheck
- npm run lint
- npm run build
- npm run db:migrate

## Security and deployment

- Never expose DATABASE_URL, NEON_AUTH_COOKIE_SECRET, R2 credentials, payment secrets, Resend keys or CRON_SECRET to browser code.
- All database access is server-side. API routes enforce role and ownership checks; PostgreSQL transactions and exclusion constraints protect financial and scheduling integrity.
- Keep R2 private. Use short-lived signed URLs; never expose permanent object keys or unrestricted bucket URLs.
- Require verified email before account ownership is trusted. New sign-ups receive the client role; privileged roles require controlled provisioning.
- Use a separate Render preview service and Neon preview branch. Do not connect the preview to production data.
- Do not accept live bookings or payments until the deployment runbook's acceptance gates pass.

## Launch inputs

GTECH still needs to approve official phone/WhatsApp number, business email, domain, registration details, VAT/tax status, privacy notice and retention schedule. Tax calculations must not be enabled until the business's tax status and treatment are confirmed.

## Release priorities

- Priority 1: public website, editable services/prices, portfolio, resource-aware booking, Golden approval, 60% deposit and balance tracking, invoices/receipts, client accounts, project tracking, admin dashboard, basic staff management and email.
- Priority 2: advanced finance, full equipment inventory/maintenance UI, payroll/commissions, promotions/loyalty, advanced analytics, WhatsApp automation and advanced gallery/client communication.
- Stage 2: the full creative community.
