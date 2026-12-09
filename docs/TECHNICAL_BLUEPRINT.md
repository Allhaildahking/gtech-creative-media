# GTECH Creative Media — Technical Blueprint

**Status:** Proposed technical baseline for review  
**Updated:** 9 December 2026  
**Scope:** Priority 1 launch, with safe foundations for Priority 2 and Stage 2  
**Business authority:** Golden, Creative Director

This document translates the approved business requirements into a buildable technical design. It is a blueprint, not a claim that infrastructure has been provisioned. No GTECH production database, storage bucket, payment gateway, or hosting environment has been created.

## 1. Engineering principles

1. Build a maintainable modular monolith first. Do not split into microservices.
2. The database is the source of truth for booking availability, payment state, permissions, and project status.
3. Critical business transitions happen server-side and are protected by database transactions and constraints.
4. Design for low operating cost, but do not use a free-tier service whose pause/sleep behaviour can silently break live bookings.
5. Keep payment, email, storage, and hosting behind provider adapters so vendors can change without rewriting business logic.
6. Build the Priority 1 customer journey end-to-end before advanced reporting, payroll, loyalty, or community.
7. All business dates and time calculations use `Africa/Lagos`; persist absolute timestamps in UTC and retain the intended timezone for display/scheduling.
8. Treat security, auditability, backup/restore, accessibility, and mobile performance as launch requirements.

## 2. Proposed application architecture

### Application

- **Framework:** Next.js App Router with TypeScript.
- **Shape:** One web application with server-side domain modules; no separate microservices for launch.
- **UI:** Responsive public website, authenticated client portal, and role-restricted GTECH Studio admin/staff workspace.
- **Domain modules:** identity/access, catalogue/pricing, availability/scheduling, bookings, quotes, billing/payments, projects/tasks, media delivery, enquiries/complaints/reviews, notifications, and audit.
- **Validation:** Shared typed schemas at boundaries, with server-side validation repeated for every mutation.
- **Testing:** Unit tests for domain rules; database integration tests for transactions/RLS; browser tests for critical customer/admin journeys.

### Data and identity

- **Primary database:** Supabase-managed PostgreSQL, subject to production plan/cost and reliability validation.
- **Authentication:** Supabase Auth with cookie-based SSR integration for Next.js using the currently documented server-side package pattern.
- **Authorisation:** Database-backed organisation roles and permissions. Do not use user-editable profile metadata for authorisation. Never trust a role sent by the browser.
- **Row security:** Enable RLS on every exposed application table. Policies must enforce ownership/assignment and role scope, not merely that a user is signed in.
- **Privileged operations:** Keep secret/service credentials server-only. Use narrowly scoped server functions for booking, payment, media grants, and admin actions.
- **Audit:** Append-only audit events for privileged and financially material actions.

### Media

- **Candidate object storage:** Cloudflare R2, with separate private client-originals/deliverables and public portfolio areas.
- Store object keys and metadata in Postgres; never store permanent public URLs for private originals.
- Upload/download access is granted server-side using short-lived, object-specific presigned URLs or an authenticated proxy. Treat presigned URLs as bearer credentials and keep expiry short.
- Watermarked previews and final originals are separate derivatives/objects. Final download permission is checked server-side against verified balance and gallery permissions.
- ZIP creation, video processing, and archive restoration run as background jobs, not inside a normal web request.

### Hosting and runtime

- **Hosting remains a decision gate.** Cloudflare's current guidance recommends vinext for new Next.js apps on Workers, but vinext is beta; the OpenNext adapter supports most Next.js features but Cloudflare documents it as the maintenance path for existing apps. Do not lock the deployment adapter until a compatibility spike proves the required App Router, auth cookies, route handlers, uploads, background jobs, image handling, and caching.
- Compare a conventional Node.js host with Cloudflare Workers using a small proof of compatibility. Do not assume a free plan is suitable for a commercial booking system.
- Production database must remain available for real booking traffic. Confirm backup, restore, monitoring, and incident procedures before accepting live payments.

### External integrations

- **Payments:** Flutterwave and KoraPay remain candidates. Build a provider interface; choose only after verifying Nigerian onboarding, NGN settlement, card/bank transfer methods, signed webhooks, idempotency, refunds, fees, and reconciliation.
- **Email:** Resend is a candidate. Confirm domain verification, sending limits, deliverability, retries, bounce handling, and transactional email cost.
- **WhatsApp:** Direct WhatsApp contact link at launch; automated messaging is Priority 2.
- **Scheduler/queue:** Use a durable scheduler/queue for hold expiry, 24-hour reminders, 48-hour booking-response expiry, delivery reminders, quote/promo expiry, gallery archive, and retryable jobs. Do not rely on in-process timers in serverless runtimes.

## 3. Critical booking engine design

### Core concepts

- A **project** represents the client's overall event/job.
- A project can contain multiple **requested services**.
- A project can contain multiple **event segments**, especially for multi-day events. Each segment stores its own date/time window, location, service coverage, and notes.
- A **booking request** is the client-facing request and approval workflow.
- A **resource allocation** reserves an individual staff member or equipment item over an effective time interval.
- A **hold** temporarily reserves the selected time and required resources during the 15-minute deposit window.
- A **manual block** represents Golden's unavailable date/time or a resource-specific block.

### Availability and allocation rules

1. Client requests a date/time; the server calculates duration from configured service defaults and package/event details.
2. Add service-specific setup, teardown, travel, and other buffers to calculate each resource's effective occupied interval.
3. Find candidate staff with required skills, availability, workload capacity, and no overlapping allocation.
4. Check required equipment and any manual blocks.
5. Return only genuinely available candidate slots to the client. UI results are advisory until a server-side hold is successfully created.
6. When checkout begins, one database transaction expires stale holds, rechecks all resources, creates the booking hold, and inserts staff/equipment allocations.
7. Enforce overlap protection in PostgreSQL with range-based exclusion constraints (using an appropriate GiST operator class/extension such as `btree_gist`) so two concurrent requests cannot reserve the same staff member or equipment over overlapping intervals.
8. The hold expires after 15 minutes unless the full 60% deposit has been received and verified within that original window. Partial payments do not extend or reset the timer.
9. Once the deposit is verified, the booking moves to **Pending Golden Approval**. Payment alone never confirms the booking. Keep the allocation reserved until Golden approves, rejects, or cancels it; send an admin alert so this queue cannot be overlooked.
10. Golden's approval is an explicit audited action. Golden can choose a different feasible slot/resource assignment. A manual override must not silently create a real resource collision; any exceptional conflict requires an explicit recorded reason and operational resolution.
11. On rejection/cancellation/expiry, release allocations transactionally and notify the client.
12. Multi-day events allocate each agreed daily event window, not every hour of every date by default.

### Suggested booking state machine

`draft → pending_request → slot_held → deposit_pending → deposit_verified_pending_approval → confirmed → in_progress → completed`

Alternative terminal/side states: `expired`, `rejected`, `cancelled`, `on_hold`, `awaiting_client_response`, `reschedule_requested`.

State transitions must be explicit, validated server-side, and written to a booking event history. Do not let the browser set a booking status directly.

### Booking response deadlines

- Alternative time offered: client has 24 hours to accept; Golden can extend.
- Pending confirmation request unanswered: reminders, then possible expiry/cancellation after 48 hours; Golden can extend.
- Fully booked date: create a non-reserving waitlist/date request and route it to Golden. If availability opens, notify both; Golden still approves.

## 4. Payment and finance architecture

- Maintain an append-only payment ledger and separate payment allocations to invoices/bookings.
- A payment is not verified because a browser redirect says success. Verify signed provider webhooks server-side; for bank transfers, require Golden's manual reconciliation.
- Store provider event IDs and enforce idempotency so duplicate webhooks cannot double-credit a booking.
- Record cash payments manually with actor, timestamp, amount, reference, and generated receipt.
- Support partial deposit payments, approved instalments, refunds, excess/duplicate payment review, reusable credits, and allocation to a future confirmed booking.
- Credit creation and use require explicit Golden approval and an audit record.
- Invoice and receipt numbers are generated server-side and uniquely constrained.
- Keep immutable invoice line snapshots so future price edits do not rewrite old invoices.
- Keep processing fees, refunds, discounts, taxes, staff payments, and operating expenses as separate ledger categories.
- Do not enable VAT collection or publish registration details until Golden confirms the legal/tax status and invoice identity.
- Final media download checks the verified outstanding balance on the server, not a client-side flag.

## 5. Security and privacy baseline

- Enforce least privilege for clients, staff, managers, finance users, and Golden.
- RLS on all exposed tables; test both allowed and denied access paths.
- Keep service-role/secret keys out of browser bundles and public environment variables.
- Store role/permission data in trusted database tables or protected app metadata, never user-editable metadata.
- Protect private media with server-issued short-lived access grants; revoke share links and keep an audit of gallery access.
- Log booking overrides, payment verification, refunds, credit creation/use, client restrictions, permission changes, exports, and sensitive media access.
- Restrict audit-event mutation; ordinary administrators must not rewrite or delete the audit history.
- Add rate limits and abuse protection to login, guest booking lookup, verification-code requests, enquiry forms, and share links.
- Support guardian consent for minors and granular portfolio consent for website, social media, and paid advertising.
- Review privacy notice, data retention, account deletion, and incident response against Nigerian data-protection requirements before launch.

## 6. Proposed repository structure

```text
src/
  app/
    (public)/
    (auth)/
    (client)/
    (studio)/
    api/
  components/
  modules/
    identity/
    catalogue/
    scheduling/
    bookings/
    quotes/
    billing/
    projects/
    media/
    communications/
    reviews/
    audit/
  lib/
    auth/
    db/
    validation/
    providers/
      payments/
      email/
      storage/
      jobs/
  styles/
  types/
supabase/
  migrations/
  tests/
docs/
```

Keep domain logic in modules, not in page components or route handlers. Route handlers/actions should authenticate, validate, call a domain operation, and return a typed result.

## 7. Build sequence

1. **Technical proof and repo foundation:** confirm framework/runtime, environment handling, lint/typecheck/test/build, CI, and local developer setup.
2. **Database foundation:** identity/roles, catalogue, project/booking core, event segments, resources, allocations, constraints, audit events, RLS tests.
3. **Booking engine:** live availability, atomic 15-minute holds, waitlist, approval state machine, reminders/expiry.
4. **Commercial flow:** quotes, invoices, payment provider adapter, transfer verification, cash receipts, ledger, balance gating.
5. **Client and Studio:** public website/catalogue/portfolio, client account/dashboard, admin/staff workflows, project tracking.
6. **Media and delivery:** private gallery, previews, consent, revisions, secure sharing, final download gating.
7. **Notifications and launch hardening:** email, durable jobs, observability, backup/restore, accessibility, mobile/performance, security tests.
8. **Priority 2 and Stage 2:** add only after Priority 1 is stable.

## 8. Decisions that must be proven before implementation is locked

- Hosting adapter/runtime compatibility and commercial plan costs.
- Supabase production plan and database availability/backup guarantees.
- Payment provider onboarding, settlement, fees, transfer verification, webhook and refund behaviour.
- R2 storage, egress, image/video processing, and archive costs.
- Resend domain verification and deliverability.
- Durable job/queue choice and retry semantics.
- Exact resource allocation policy for staff workload/capacity and equipment requirements.
- Data retention and privacy/legal approval.

## 9. Acceptance criteria for the technical foundation

- A client cannot read another client's booking, invoice, payment, complaint, or gallery.
- A staff member cannot read unassigned projects or restricted financial records.
- A browser cannot grant itself admin permissions or mark a payment/booking as verified/confirmed.
- Two simultaneous attempts cannot hold the same staff/equipment interval.
- Expired holds release all associated allocations exactly once.
- A duplicate webhook does not create a duplicate payment or deposit credit.
- A client cannot download final originals while a verified balance remains.
- A revoked/expired share link no longer grants access.
- A backup can be restored and the restored application passes core booking/payment tests.
- All critical flows work on mobile, including low-memory Android devices and slow connections.

## 10. Current status

**Planning only.** The repository has product and architecture documentation, but no GTECH application code or production infrastructure has been provisioned. Do not create a paid project, payment account, domain, or production bucket without the required user/management approval.
