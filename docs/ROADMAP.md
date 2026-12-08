# Product Roadmap

This roadmap reflects the confirmed product decisions as of 8 December 2026. Detailed audit findings and remaining Stage 1 blockers are tracked in [STAGE_1_AUDIT.md](STAGE_1_AUDIT.md).

## Stage 0 — Discovery and foundation

- [x] Create project repository and documentation foundation
- [x] Record product vision and Stage 1 requirements
- [x] Confirm official booking and cancellation policy
- [x] Confirm 60% deposit / 40% balance workflow
- [x] Confirm one booking per calendar day and 15-minute temporary hold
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
- [ ] Availability calendar, blocked dates, atomic 15-minute holds
- [ ] Booking policy display and versioned acceptance record
- [ ] Guest and registered-client booking flows
- [ ] Card checkout and bank-transfer proof/manual verification
- [ ] Payment reconciliation, receipts, invoices, and refund tracking
- [ ] Custom quotations, promo codes, and approved extras

### Client experience and support
- [ ] Client accounts, password recovery, and booking history
- [ ] Client notification centre and transactional email
- [ ] Issue reporting, attachments, responses, and status tracking
- [ ] Privacy requests and account/data deletion workflow

### GTECH Studio
- [ ] Admin dashboard and monthly/weekly/daily calendar
- [ ] Booking, client, package, service, portfolio, and announcement management
- [ ] Payment tracking, expenses, financial reports, and PDF exports
- [ ] Configurable email alerts and admin notification centre
- [ ] Audit log, client/booking exports, and role-ready access model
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
- [ ] Community feed and project sharing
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
