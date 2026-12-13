# GTECH Creative Media — Technical Architecture

## 1. Architecture goals

Build one maintainable platform for GTECH's Stage 1 business workflows, with a foundation that can support the Stage 2 creative community without a rewrite.

Priorities:

- Mobile-first performance on ordinary Android devices.
- Secure booking, payment, client-data, and private-media workflows.
- Low operating cost during development, with a clear production upgrade path.
- A modular codebase that one developer can build and maintain.
- Avoid premature microservices and unnecessary infrastructure.

## 2. Current migration stack

| Layer | Technology | Responsibility |
|---|---|---|
| Web application | Next.js + TypeScript | Public website, booking flow, client dashboard, GTECH Studio |
| UI | React + accessible component system | Responsive interface and reusable interactions |
| Main application backend | Next.js server-side routes and services, TypeScript | Business rules, integrations, privileged operations |
| Database | Neon PostgreSQL | Bookings, clients, payments, packages, reports, notifications, audit records |
| Authentication | Neon Managed Auth | Client and staff sign-in, password recovery, sessions |
| Authorisation | Server-side role and ownership checks, PostgreSQL constraints and transactional functions | Enforce access to client, staff, financial, and media records |
| Media object storage | Cloudflare R2 | Private original files, watermarked previews, archives |
| Edge / hosting | Render Node.js web service (separate preview; free-tier spin-down limits apply) | Application hosting and edge delivery |
| Email | Resend | Transactional email and configurable operational alerts |
| Payments | Provider selected after evaluation of Flutterwave and KoraPay | Card checkout, payment verification, refunds |
| Source control and CI | GitHub | Version history, reviews, automated checks and deployment workflow |
| Specialised high-performance services | Rust, when justified | Isolated CPU-heavy or performance-sensitive services |

Pin dependency versions and commit lockfiles. Verify current platform compatibility, quotas, and pricing before production deployment.

## 3. Application structure

Use a **modular monolith**: one deployable application with clearly separated domain modules. Do not split the system into microservices at launch.

Suggested application modules:

- Public site: homepage, services, packages, portfolio, announcements, reviews, enquiries.
- Booking: date availability, temporary holds, booking confirmation, cancellation requests.
- Payments: deposits, balances, receipts, invoices, manual transfer verification, refunds.
- Clients: accounts, profiles, booking history, preferences, deletion requests.
- Galleries: private media, previews, download permissions, sharing, revisions, archives.
- GTECH Studio: dashboard, calendar, client records, portfolio management, reports.
- Team: staff accounts, role-based permissions, assignments, staff notification preferences.
- Notifications: in-app notification centres, email preferences, transactional email.
- Support: issue reports, attachments, replies, status tracking.
- Audit: protected records of sensitive administrative actions.

Keep business logic in server-side domain services rather than scattering it across UI components or database access code. Neon Auth is the identity provider; all business data access goes through a server-only pg pool. The browser never receives a database credential. R2 buckets remain private; the application signs upload/download requests only after checking project ownership and payment permissions.

## 4. Core data and booking integrity

PostgreSQL is the source of truth for business records.

The booking flow must enforce the one-booking-per-calendar-day rule under concurrency:

1. Check that the date is not confirmed, blocked, or held by another active checkout.
2. Create a 15-minute temporary hold atomically.
3. Require the 60% deposit.
4. Confirm the booking only after a verified payment event.
5. Release expired holds and holds associated with failed or abandoned payments.

Use database transactions and appropriate constraints/locking so two simultaneous requests cannot reserve the same date. **Africa/Lagos (WAT, UTC+1) is the confirmed authoritative business timezone.** Enforce the one-booking-per-day rule against the Africa/Lagos calendar date; do not derive the booking date from the client's device timezone. Store instants as timezone-aware timestamps, store the business booking date explicitly, and apply Africa/Lagos when calculating hold expiry, shoot reminders, quote/promo expiry, and scheduled publishing.

Payment webhooks must be authenticated, idempotent, and verified server-side. Never trust a browser redirect or client-submitted payment status as proof of payment. Late verified payments must use the same atomic date-availability constraint as normal confirmation; a late payment must never override another confirmed booking.

Treat verified underpayments as partial payment records, not booking confirmation. Allow a client to submit a top-up for the outstanding deposit difference. Confirmation requires the cumulative verified deposit to meet the full 60% requirement. Do not extend the original checkout hold for a partial payment; after expiry, a top-up must pass a fresh atomic availability check. Keep each payment event immutable and idempotent, and flag a completed payment for admin resolution if the date is no longer available.

When verified payments exceed the required 60% deposit but do not exceed the booking total, confirm the booking and automatically apply the additional amount to the outstanding balance. Calculate the balance from the booking total minus all verified payments, using integer minor units. Record each payment separately and preserve an immutable payment history. If the verified total exceeds the full booking amount, or the client requests a different treatment of the excess, flag it for Golden/admin; do not automatically issue a refund or create a credit.

Golden may reschedule a confirmed booking through a privileged server-side domain operation. Check the destination date against confirmed bookings, active holds, and blocked dates, then update the booking date and availability constraints in one database transaction. Release the original date only if the move commits successfully; reject conflicts without changing the original booking. Preserve payment and policy-acceptance history. Record the actor, old date, new date, reason, and timestamp in the protected audit log, then notify the client by email and in-app notification where available. The client-initiated 72-hour rescheduling policy remains distinct and still applies to client requests.

Golden may move a confirmed booking through a privileged server-side operation. In one database transaction, validate the destination Africa/Lagos business date against confirmed bookings, active holds, and blocked dates, then update the booking date. If validation fails, make no change and retain the original reservation. Record the actor, original and destination dates, timestamp, and reason in the protected audit log. Preserve payment transactions and policy-acceptance evidence unchanged. After a successful commit, enqueue a client notification. Client-requested rescheduling remains subject to the official 72-hour policy and GTECH approval; this admin operation represents a GTECH-initiated change.

## 5. Security and access control

- Enable Row Level Security on exposed application tables and write policies for each access pattern.
- Treat role and permission data as trusted server-managed data; never authorise access from user-editable profile metadata.
- Keep database and storage credentials, payment secrets, email API keys, and storage credentials server-side only.
- Use least-privilege staff roles. Golden retains full control; staff see only records and actions required by their role and assignments.
- Enforce gallery view/download permissions on the server for individual files and ZIP downloads.
- Keep R2 buckets private. Issue short-lived, scoped access links only after authorisation.
- Validate uploads server-side, restrict file types and sizes, and safely process attachments.
- Rate-limit authentication, booking, payment, enquiry, and upload endpoints.
- Maintain an append-only or otherwise protected audit trail for sensitive administrative actions.
- Provide secure password recovery and session revocation for account suspension or deletion workflows.
- Essential transactional and security messages cannot be disabled by marketing or operational email preferences.

## 6. Media workflow

Store original photos, videos, watermarked previews, and archived assets in private Cloudflare R2 storage.

The application database stores metadata and ownership/permission records, not large media binaries.

Media delivery flow:

1. Upload through a controlled server-authorised flow.
2. Validate file type, size, and ownership.
3. Generate or store watermarked previews separately from originals.
4. Serve previews through authorised, time-limited access.
5. Unlock original downloads only after the outstanding 40% balance is verified.
6. Enforce share-link permissions and expiry on every access route.
7. Archive media after the 30-day gallery access period rather than deleting it.

Before launch, test realistic upload sizes, video playback, ZIP generation, storage use, and download bandwidth. Confirm current R2 pricing and limits.

## 7. Notifications and email

In-app notifications and email delivery are separate channels.

- Clients have a notification centre for booking, payment, gallery, and support updates.
- Golden has a separate GTECH Studio notification centre.
- Golden chooses which operational events trigger email alerts.
- Future staff can manage personal notification preferences, subject to role restrictions and organisation-wide mandatory settings.
- Essential account, security, and transactional messages remain enabled where required.
- Resend is the preferred email provider, subject to verified current limits, domain setup, and deliverability.
- WhatsApp at launch is a direct WhatsApp Business contact link; automated WhatsApp messaging is deferred.

## 8. Rust policy

Rust is part of the approved technology stack, but it is not required for the first release.

Use Rust only for a clearly isolated service when profiling or operational evidence justifies it—for example, CPU-intensive media processing or another workload where it offers a meaningful benefit.

Do not introduce a separate Rust API merely for novelty. The main application remains TypeScript to keep the core product straightforward to build and maintain.

## 9. Deployment, environments, and reliability

Maintain separate development, preview/staging, and production environments.

- Never use production client or payment data in development.
- Keep environment secrets out of Git and client bundles.
- Run type checks, linting, unit tests, and relevant integration tests in CI.
- Test booking concurrency, payment webhook replay, permission boundaries, private media access, and expiry jobs before launch.
- Configure database backups and test restoration before production.
- Monitor application errors, failed emails, payment webhook failures, storage usage, and scheduled-job execution.
- Confirm Render Node.js compatibility for the chosen Next.js features before committing to production hosting.
- Free tiers are suitable for development and evaluation, not a guarantee of production reliability. Upgrade services as needed before accepting real customer bookings.

## 10. Integrations still to evaluate

These choices are not final until tested against GTECH's Nigerian business requirements:

- Payment gateway: Flutterwave versus KoraPay, including NGN settlement, fees, refunds, webhook reliability, and onboarding requirements.
- Email: Resend account limits, sender-domain verification, and deliverability.
- Hosting: Render Node.js compatibility with the selected Next.js version and required runtime features.
- Storage: current R2 pricing, free allowances, request costs, and expected media bandwidth.

## 11. Delivery sequence

1. Confirm the Stage 1 product scope and unresolved business rules.
2. Validate provider accounts, limits, pricing, and deployment compatibility.
3. Establish the application skeleton, environments, CI, and database security baseline.
4. Build and test the core booking and payment workflows.
5. Build client accounts, GTECH Studio, media delivery, notifications, and support workflows.
6. Complete security, accessibility, performance, backup, and operational testing.
7. Launch Stage 1; plan the creative community and other deferred capabilities for Stage 2.

This document records the recommended architecture. It does not mean infrastructure has been provisioned or implementation has started.


## Official business requirements update — 8 December 2026

Golden's completed Stage 1 questionnaire supersedes any conflicting assumptions elsewhere in this architecture document.

### Booking and resource allocation

The system must **not** enforce one booking per calendar day. Multiple bookings may occur on the same Africa/Lagos business date when their time slots and required resources do not conflict. Model availability using:

- Service duration and any setup, teardown, travel, or buffer time.
- Time-slot overlap and administrator-blocked dates/time ranges.
- Staff capability, assignment, and availability.
- Equipment/resource requirements and capacity.
- Multi-service bookings and multi-day events, reserving all required date/time intervals and resources.
- A client-selected preferred slot followed by GTECH review and final schedule confirmation.
- A waitlist/date-request record for unavailable dates.

Use transactional database constraints/locking or an equivalent serializable allocation operation to prevent overlapping resource allocations under concurrent booking attempts. The 15-minute checkout hold remains, but it must reserve the relevant slot/resource allocations, not an entire calendar date. A multi-payment deposit may satisfy the 60% threshold only when the full amount is verified before the original hold deadline.

### Payment methods and reconciliation

Support bank transfer, debit card, and cash. Bank transfers require a unique booking/payment reference plus receipt upload, but the receipt is evidence only; Golden manually verifies the transfer. Cash is recorded by an authorised administrator and creates a payment record. Unmatched transfers remain unallocated pending investigation. Duplicate and over-total payments are flagged for administrator resolution; refunds or credits require explicit approval and immutable records. Do not automatically assign unidentified payments or silently create client credit.

### Financial and operational modules

Include expense categories and reporting for revenue, verified payments, outstanding balances, expenses, refunds, additional payments, and estimated profit. Report definitions must specify treatment of partial payments, refunds, unpaid bookings, and recognition dates. Staff accounts must be manageable by Golden; staff dashboards and resource scheduling should use least-privilege roles and assignment-scoped access.

### Release-scope caution

The full creative community is confirmed for Stage 2 and excluded from Stage 1. Keep the architecture modular enough to add it later, but do not build a community feed, creative social profiles, likes, comments, or community collaboration features in the first release. Stage 1 reviews and testimonials remain in scope.


The user has explicitly confirmed that the full creative community belongs in Stage 2. This is a settled release decision, not an open scope question.


## 8. Architecture implications from final management responses — 9 December 2026

The 85-question management response is the current business baseline. The full requirements and pricing are recorded in [PRODUCT_BRIEF.md](PRODUCT_BRIEF.md); implementation risks and phase gates are tracked in [STAGE_1_AUDIT.md](STAGE_1_AUDIT.md).

### Domain model additions

- **Service catalogue:** service categories, packages, versioned price/inclusion snapshots, add-ons, availability/activation, quote rules, configurable duration estimates, buffers, tax configuration, and urgency surcharges.
- **Booking/project:** one project may contain multiple services and multiple daily event segments; one combined quote/invoice with itemised lines; separate preferred schedule and Golden-approved final schedule; alternative-slot response deadline; expiry/reminder timestamps.
- **Resource scheduling:** time intervals per day, staff skills/availability/workload, equipment availability/assignments, per-service setup/teardown/travel buffers, manual blocks, waitlist/date requests, and atomic allocation/hold transactions. Multi-day events reserve specified time windows, not full days by default.
- **Payment ledger:** immutable payment events, manual cash receipt references, transfer verification, partial deposits, instalments, refunds, duplicate/excess payment approvals, account credits, and allocation to confirmed future bookings. Preserve audit trail and never silently auto-create credit.
- **Projects/tasks:** project lifecycle, assigned staff, task status/deadlines, client review, overtime approvals, and delivery milestones.
- **Finance:** expense records, staff pay/commissions, payment processing expenses, taxes, discounts, refunds, and reportable project costs. Priority 2 reporting/payroll interfaces can follow Priority 1.
- **Media/consent:** per-channel promotional consent, withdrawal, private booking flag, guardian consent for minors, revision deadline, gallery expiry extension, restoration request, and secure share permissions.
- **Client operations:** account inactivity review date, client restrictions with reason/reversal, complaints and reopening, reviews restricted to completed/verified bookings.
- **Admin/configuration:** editable contact/domain/registration/tax settings, service catalogue, policies, permission matrix, alerts, promotions, and dashboard metrics.

### Scheduling invariants

1. All business-time calculations use Africa/Lagos.
2. A multi-day project stores separate event segments (date + start/end + location + services) and reserves only the approved time windows plus applicable buffers.
3. Availability is computed against all required staff/equipment and time intervals, plus manual blocks and existing active holds/confirmed allocations.
4. Client-facing slots are shown only after a server-side availability check.
5. A 15-minute hold must reserve the slot and required resources atomically; partial payments do not extend/reset the hold.
6. Golden's approval is required before official confirmation. Payment received alone does not override this approval gate.
7. Golden can override recommendations only through an explicit audited admin action; overrides must not silently create resource conflicts. Any exceptional override needs a recorded reason and explicit conflict acknowledgement.
8. Waitlist/date requests do not reserve resources. If a slot opens, notify the client and Golden; Golden approves before confirmation.
9. A proposed alternative slot has a 24-hour client response deadline, extendable by Golden. Pending confirmation requests may expire after 48 hours without response, with reminders and an admin extension control.
10. Duration estimation is advisory: Golden's configured service defaults and approved per-booking duration remain authoritative. Per-service preparation, teardown, and travel buffers are configurable.

### Release boundary

Priority 1 contains the complete booking/payment/approval path, public service catalogue, client accounts/dashboard, projects, admin overview, basic staff management, email, portfolio, and reviews. Priority 2 includes advanced finance reports, equipment inventory/maintenance UI, payroll/commissions, promotions/loyalty campaigns, advanced analytics, WhatsApp automation, advanced gallery features, automated refunds where provider-supported, and advanced client communication.

Even where an administrative UI is deferred, the underlying schema and safe integration points should be planned. Resource availability checks and basic equipment assignment are still needed for scheduling correctness in Priority 1. The creative community remains Stage 2, not Priority 1.
