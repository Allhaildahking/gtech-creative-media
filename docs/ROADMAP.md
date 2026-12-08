# Product Roadmap

This roadmap reflects the confirmed product decisions as of 8 December 2026. Detailed audit findings and remaining Stage 1 blockers are tracked in [STAGE_1_AUDIT.md](STAGE_1_AUDIT.md).

## Stage 0 — Discovery and foundation

- [x] Create project repository and documentation foundation
- [x] Record product vision and Stage 1 requirements
- [x] Confirm official booking and cancellation policy
- [x] Confirm 60% deposit / 40% balance workflow
- [x] Confirm resource-aware multiple bookings per day, multi-day reservations, combined services, and 15-minute temporary holds
- [x] Confirm guest booking and client account approach
- [x] Confirm private gallery, watermarked preview, balance-gated delivery, and archive requirements
- [x] Confirm initial admin/staff access principles
- [x] Confirm client and admin notification-centre requirements
- [x] Confirm cinematic dark visual direction
- [x] Document recommended technical architecture
- [x] Complete initial Stage 1 requirements audit
- [ ] Resolve P0 decisions in the Stage 1 audit
- [ ] Validate payment, email, hosting, and storage providers and production costs
- [ ] Define detailed responsive layouts, design tokens, and approved production assets

## Stage 1 — Core GTECH platform

### Public experience
- [ ] Brand website, services, packages, extras, and FAQs
- [ ] Portfolio, project pages, testimonials, and announcements
- [ ] Enquiry/contact forms and newsletter consent/unsubscribe
- [ ] Responsive mobile-first cinematic design

### Booking and payments
- [ ] Resource-aware availability calendar, time slots, staff/equipment allocation, blocked periods, waitlist, and atomic 15-minute holds
- [ ] Booking policy display and versioned acceptance record
- [ ] Guest and registered-client booking flows
- [ ] Card checkout, bank-transfer reference + receipt/manual verification, and administrator-recorded cash payments
- [ ] Payment reconciliation for partial, duplicate, unmatched, and over-total payments; receipts, invoices, approved refunds/credits
- [ ] Custom quotations, promo codes, and approved extras

### Client experience and support
- [ ] Client accounts, password recovery, and booking history
- [ ] Client notification centre and transactional email
- [ ] Issue reporting, attachments, responses, and status tracking
- [ ] Privacy requests and account/data deletion workflow

### GTECH Studio
- [ ] Admin dashboard and monthly/weekly/daily calendar
- [ ] Booking, client, package, service, portfolio, and announcement management
- [ ] Payment tracking, expenses, estimated-profit reports, and PDF exports
- [ ] Configurable email alerts and admin notification centre
- [ ] Audit log, client/booking exports, staff account management, and role-ready access model
- [ ] Custom client email with recipient safeguards and send history

### Media delivery
- [ ] Private media upload and processing
- [ ] Watermarked previews and balance-gated original downloads
- [ ] Secure guest gallery access and share links with permissions
- [ ] Individual downloads and asynchronous gallery ZIP downloads
- [ ] Revision requests, archive, and approved archive restoration

### Launch readiness
- [ ] Security, privacy, accessibility, and performance testing
- [ ] Payment webhook and booking-concurrency testing
- [ ] Backup/restore drill and operational runbook
- [ ] Production provider configuration and cost review

## Stage 2 — Creative network

- [ ] Creative member profiles
- [ ] Community feed and project sharing (Stage 2 confirmed; excluded from Stage 1 launch)
- [ ] Likes and comments
- [ ] Creative discovery
- [ ] Collaboration opportunities
- [ ] Community moderation and reporting

Stage 2 product questions will be handled when Stage 2 planning begins.

## Stage 3 — Growth and expansion

- [ ] Automated WhatsApp messaging, subject to budget and provider approval
- [ ] Push notifications, if validated by user demand
- [ ] Referral or loyalty features
- [ ] Expanded analytics and integrations
- [ ] Equipment/inventory and advanced team operations, if needed

## Release principles

- Ship complete, tested end-to-end workflows rather than disconnected feature demos.
- Keep the platform usable on mobile throughout development.
- Validate business-critical workflows with Golden before production release.
- Do not allow community development to block core booking and client operations.
- Do not treat free-tier quotas as a production reliability plan.


## Official business questionnaire update — 8 December 2026

Golden's 38 official responses are now recorded in the product brief and Stage 1 audit. The previous one-confirmed-booking-per-day assumption is withdrawn. Stage 1 booking work must support multiple non-conflicting bookings per day, service combinations, multi-day events, client-selected preferred time slots, admin schedule approval, waitlists, and atomic staff/equipment allocation. Payment methods include bank transfer, card, and manually recorded cash. The full requirements and remaining blockers are in [STAGE_1_AUDIT.md](STAGE_1_AUDIT.md).

**Scope decision confirmed:** the full community feed is Stage 2 and excluded from the first launch. Stage 1 includes reviews and testimonials only. Staff account management is confirmed; staff self-service dashboards need a release-phase decision.


The user has explicitly confirmed Stage 2 for the full creative community. Do not include social-feed functionality in the Stage 1 launch scope.
