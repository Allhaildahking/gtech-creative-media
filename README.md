# GTECH Creative Media Platform

A digital home and business operating platform for GTECH Creative Media. The full creative community remains a Stage 2 feature; Stage 1 focuses on the public brand, client workflows, bookings, finance, projects and day-to-day studio operations.

## Product scope

- **Public experience:** brand discovery, service catalogue, package pricing, enquiries and booking requests.
- **Client experience:** account/guest booking, quotes, invoices, payment evidence, project progress, consent, reviews and private delivery access.
- **GTECH Studio:** management of enquiries, bookings, quotes, payments, projects, staff tasks, resource availability, service catalogue, complaints and basic expenses.
- **Stage 2:** creative profiles, social feed, likes, comments, discovery, collaboration and community moderation.

## Approved visual direction

Cinematic dark foundations, white typography, restrained gold/yellow highlights, sparing red lighting accents, and photography-led layouts. Mobile-first responsive design; avoid clutter and generic template styling.

## Current implementation status

Stage 1 is merged into `main`. The repository contains the first broad Stage 1 implementation, not just a scaffold:

- Next.js 15 App Router, React 19 and TypeScript.
- Supabase SSR authentication, including anonymous sign-in for guest booking.
- Public home, services, contact, booking, registration, login, privacy and terms pages.
- Client account and project views.
- Management screens for bookings, enquiries, projects, finance, resources, services and support.
- Staff task and leave views.
- API routes for booking requests/holds, quote acceptance, payments/proofs, receipts, projects, services, resource management, client requests, complaints, reviews, deliveries and staff operations.
- 34 SQL migrations for the domain schema, RLS, scheduling, resource allocation, quotes/invoices, payment ledger, receipts, notifications, private media, consent, expense tracking finance-role scoping baseline equipment requirements and removal of the legacy booking-hold RPC.
- Private storage buckets and signed delivery access.
- Database-backed notification outbox and scheduled dispatch endpoint.
- GitHub Actions workflow for typecheck, lint, production build and clean local migration reset.
- Server-checked 30-minute booking start-time suggestions, with the final 15-minute hold remaining authoritative.

This inventory describes committed code. It does **not** mean all workflows have passed integration tests or are ready for production.

## Technical documentation

- [Product brief](docs/PRODUCT_BRIEF.md)
- [Roadmap](docs/ROADMAP.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Technical blueprint](docs/TECHNICAL_BLUEPRINT.md)
- [Database design](docs/DATABASE_DESIGN.md)
- [Stage 1 requirements audit](docs/STAGE_1_AUDIT.md)
- [Stage 1 implementation audit](docs/STAGE_1_IMPLEMENTATION_AUDIT.md)
- [Deployment runbook](docs/DEPLOYMENT_RUNBOOK.md)

## Local development

Requirements: Node.js 20.9+, npm, Docker, and the Supabase CLI.

1. Install dependencies: `npm install`.
2. Copy `.env.example` to `.env.local` and configure the local Supabase URL and anon key.
3. Start local Supabase: `npx supabase start`.
4. Apply migrations and seed the local database: `npx supabase db reset`.
5. Start Next.js: `npm run dev`.

Quality commands:

- `npm run typecheck`
- `npm run lint`
- `npm run build`

The current quality workflow runs those three commands in GitHub Actions. A green run must be confirmed on the current PR head before merge.

## Security and production readiness

- Never expose `SUPABASE_SERVICE_ROLE_KEY`, payment secrets, Resend keys or `CRON_SECRET` to browser code.
- Privileged mutations must remain behind authenticated server routes and service-role-only database functions.
- Keep payment proof uploads and client deliveries in private storage.
- Verify all migrations against a clean local database and test RLS with each role before deployment.
- Configure a reliable scheduled invocation for `/api/internal/dispatch` with `Authorization: Bearer <CRON_SECRET>`; do not rely on an in-process timer.
- Do not accept live bookings or payments until production database, hosting, email domain, payment provider, backups, monitoring and security tests are configured.

## Launch inputs

GTECH still needs to provide/approve official phone and WhatsApp number, business email, domain, registration details, VAT/tax status, privacy notice and retention schedule. Tax calculations must not be enabled until the business's tax status and treatment are confirmed.

## Release priorities

- **Priority 1:** public website, editable services/prices, portfolio, live resource-aware booking, Golden approval, 60% deposit and balance tracking, invoices/receipts, client accounts, project tracking, admin dashboard, basic staff management, email and reviews.
- **Priority 2:** advanced finance, full equipment inventory/maintenance UI, payroll/commissions, promotions/loyalty, advanced analytics, WhatsApp automation and advanced gallery/client communication.
- **Stage 2:** the full creative community.

