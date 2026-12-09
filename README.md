# GTECH Creative Media Platform

A digital home and operating platform for GTECH Creative Media.

The goal is to bring GTECH's public brand presence, creative work, and client operations into one connected platform, with the creative community planned for Stage 2.

## Product vision

This is **more than a photography website**. The platform is intended to support:

- **Discover GTECH** — introduce the brand, services, team, projects, and announcements.
- **Explore creative work** — browse photography, videography, cinematography, event coverage, content creation, and graphic design.
- **Work with GTECH** — enquire, request bookings, track booking and payment status, and access delivered media.
- **Manage the business** — organise clients, bookings, packages, payments, content, and day-to-day operations.
- **Future community (Stage 2)** — help photographers, models, videographers, designers, creators, and brands discover one another and collaborate after the core business platform launches.

## Product areas

The planned product has three connected areas:

1. **Public experience** — brand discovery, services, portfolio, packages, enquiries, bookings, and updates.
2. **Client experience** — client accounts, private media galleries, booking/payment history, and project updates.
3. **GTECH Studio** — administration for bookings, clients, payments, services, media, staff, and business operations. Community moderation is planned for Stage 2.

## Approved visual direction

GTECH selected a cinematic dark visual concept: near-black foundations, dramatic red lighting, gold/yellow highlights and calls to action, white typography, glass-style surfaces, and large photography-led compositions.

The approved mockup guides the visual language. Responsive layouts and detailed design tokens still need to be worked out before implementation.

## Development approach

Work will be delivered in stages, prioritising the core business workflow before expanding the community features. See [the product brief](docs/PRODUCT_BRIEF.md) and [the roadmap](docs/ROADMAP.md).

## Current status

**Business discovery and architecture documented; implementation has not started.** Golden has completed the 85-question management requirements response. The initial release prioritises the public website, resource-aware bookings, payments, client experience, projects, admin operations, basic staff management, email, portfolio, and reviews. Advanced operations are phased into Priority 2; the full creative community is Stage 2.

## Repository principles

- Build real, usable workflows rather than static UI demonstrations.
- Design mobile-first, with responsive desktop experiences.
- Keep performance, accessibility, privacy, and security in scope from the start.
- Keep business-critical features independent of the Stage 2 creative community.
- Document important product and technical decisions as they are made.

## Ownership and collaboration

This repository is maintained by the project team for GTECH Creative Media. Product decisions should be validated with GTECH before they become implementation requirements.


## Release scope

- **Priority 1 launch:** public website, editable services/pricing, portfolio, live resource-aware booking and Golden approval, deposit/payment/invoice/receipt workflows, client accounts, project tracking, admin dashboard, basic staff management, email, reviews/testimonials.
- **Priority 2:** advanced finance, equipment inventory/maintenance UI, payroll/commissions, loyalty/promotions, analytics, WhatsApp automation, advanced gallery and client communication, gateway refunds where supported.
- **Stage 2:** creative profiles, social feed, likes, comments, discovery, collaboration, and moderation.

See [the final product requirements](docs/PRODUCT_BRIEF.md), [architecture](docs/ARCHITECTURE.md), [Stage 1 audit](docs/STAGE_1_AUDIT.md), and [roadmap](docs/ROADMAP.md). Official contact details, domain, business registration/tax status, and privacy approval remain launch inputs to be supplied by GTECH.


## Technical planning

- [Technical blueprint](docs/TECHNICAL_BLUEPRINT.md) — proposed application architecture, booking engine, integrations, security and build sequence.
- [Database design plan](docs/DATABASE_DESIGN.md) — logical data model, relationships, scheduling constraints, payment ledger and RLS design.

These are planning documents, not applied migrations or provisioned infrastructure.


## Application foundation

The `feat/stage-1-foundation` branch contains the first application scaffold:

- Next.js App Router + TypeScript.
- Initial dark, cinematic responsive public landing page.
- Supabase browser/server SSR clients and session-refresh middleware.
- Supabase local project configuration.
- Initial PostgreSQL migration for profiles, service catalogue, projects, event segments, booking requests, holds, staff/equipment resources, resource allocations, and booking event history.
- Row-level security enabled with narrowly scoped initial public/client read policies.
- PostgreSQL GiST exclusion constraint to prevent overlapping active allocations for the same resource.

### Local setup

1. Install Node.js 20.9 or later.
2. Run `npm install`.
3. Copy `.env.example` to `.env.local` and add the Supabase project URL and anon/publishable key.
4. Run `npx supabase start` after installing the Supabase CLI.
5. Apply local migrations with `npx supabase db reset`.
6. Run `npm run dev`.

The migration is a development baseline and has not yet been applied to a live database. Before launch, add and test the trusted staff/admin authorization layer, atomic booking/hold RPCs, payment ledger/webhooks, operational screens, and private media access. Do not expose service-role credentials to the browser.
