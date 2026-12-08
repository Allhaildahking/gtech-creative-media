# Stage 1 Requirements Audit

**Audit date:** 8 December 2026  
**Repository:** `Allhaildahking/gtech-creative-media`  
**Scope reviewed:** `README.md`, `docs/PRODUCT_BRIEF.md`, `docs/ROADMAP.md`, `docs/ARCHITECTURE.md`, and `CONTRIBUTING.md`.

## 1. Executive result

The product brief captures a substantial amount of the agreed Stage 1 scope. The architecture is a sensible starting direction, but the project is **not yet ready for implementation or production launch**.

The main risks are not missing pages. They are unresolved operational edge cases around bank-transfer timing, payment reconciliation, guest identity and gallery access, media processing, scheduled jobs, privacy/retention, and production operations. Several planning documents also still describe decisions as unconfirmed even though they have since been agreed.

No application code or infrastructure was changed as part of this audit.

## 2. Confirmed decisions that should be treated as settled

- Official booking policy: 60% deposit; deposit non-refundable after payment and booking confirmation, subject to the official policy's GTECH-failure refund provision; remaining 40% due before full-quality delivery.
- Rescheduling requires contacting GTECH at least 72 hours before the session and is subject to GTECH approval and availability.
- One confirmed booking per calendar day.
- A 15-minute temporary checkout hold; confirmation only after verified deposit.
- Guest booking remains available; client accounts use email and password.
- Bank transfer and debit card are launch payment methods. Flutterwave and KoraPay remain candidates, not selected providers.
- Clients can preview watermarked media; originals unlock after verified balance payment.
- Gallery access lasts 30 days after final delivery, then media is archived rather than deleted.
- Client communication at launch is WhatsApp contact plus the platform's issue-reporting workflow; no live chat.
- Client and admin notification centres are required. Golden chooses operational email alerts; future staff can manage their own preferences within Golden's controls.
- Golden is sole administrator at launch. Future staff access is least-privilege and role-based.
- Stage 2 community decisions are intentionally deferred.
- Main stack: Next.js/TypeScript, Supabase/PostgreSQL, Cloudflare R2, Resend, GitHub; Rust only for justified specialised workloads.

## 3. Documentation inconsistencies to fix

1. `docs/PRODUCT_BRIEF.md` still lists the payment split, cancellation policy, and media storage/delivery rules as open decisions even though these have been confirmed. The provider choice and production pricing/limits remain open.
2. `docs/ROADMAP.md` still marks booking, payment, team-access, and media-delivery rules as unconfirmed. It also puts reminders in Stage 3 even though the 24-hour shoot reminder and other transactional email are Stage 1 requirements.
3. `README.md` says detailed workflows and technical architecture still need confirmation, which is now outdated.
4. The roadmap does not enumerate the full Stage 1 scope: finance/expenses, custom quotations and promotions, issue reports, notifications, email preferences, media sharing/revisions, exports, audit log, and reporting.
5. The architecture is a recommendation, not a verified deployment design. Cloudflare Workers/OpenNext compatibility, scheduled-job strategy, database backup/restore, and provider accounts still need validation.

## 4. High-priority product and operational gaps

### P0 — Resolve before implementing the affected workflow

**A. Late bank-transfer verification — business rule now confirmed**
- The 15-minute hold expires strictly and releases the date if payment has not been verified.
- A transfer verified after expiry triggers a fresh, atomic availability check.
- If the date remains available, the booking may be confirmed against the verified deposit.
- If the date has since been booked or blocked, the late payment is flagged for Golden. The client contacts GTECH to arrange a refund or reschedule.
- A late payment must never displace another client's confirmed booking or create a double booking.
- Remaining implementation details: define payment matching, duplicate/under/overpayment handling, and the admin reconciliation interface.
- Underpayment handling is now defined: record a verified transfer below the required 60% deposit as partial; allow the client to pay the difference; do not confirm until the full deposit is verified. The original 15-minute hold is not extended. If it expires before the full deposit is verified, release the date; a later top-up requires a fresh atomic availability check. If unavailable, flag the payment for Golden's resolution.
- Additional deposits are now defined: once the verified total reaches at least 60%, confirm the booking. Any amount above the required deposit automatically reduces the outstanding balance. Record the full payment amount and recalculate the balance. If a client pays more than the full booking total or wants excess funds handled differently, they must contact Golden/admin; do not automatically refund or create a separate credit.

**B. Date and calendar semantics — timezone confirmed**
- Africa/Lagos (WAT, UTC+1) is the authoritative business timezone for calendar-day uniqueness, booking cutoffs, the 15-minute hold, 24-hour reminders, quote/promo expiry, and scheduled publishing.
- The one-booking-per-day rule is enforced against the Africa/Lagos calendar date.
- Date changes during an active hold are defined: release the old date immediately, attempt a fresh availability check for the new date, and hold it only until the original 15-minute deadline. A date change does not restart or extend the timer. If the new date is unavailable, no new hold is created.
- Admin moves of confirmed bookings are now defined: Golden may move a booking only after an atomic availability check on the destination date. Check confirmed bookings, active holds, and blocked dates. Keep the original booking unchanged if the move fails; release its old date only after a successful move. Preserve payment and policy-acceptance history, notify the client, and log actor, old/new dates, timestamp, and reason. The client-initiated 72-hour rescheduling policy remains distinct and still applies to client requests.

**C. Guest identity and access recovery**
- Specify how guest bookings are linked to a client account if the guest later registers.
- Define secure verification for guest booking lookup and private gallery access; avoid relying on guessable booking IDs or email-only access.
- Define lost/expired verification-code recovery and link revocation.
- Ensure a shared gallery link can be revoked without invalidating the client's own access.

**D. Payment lifecycle**
- Define payment states for initiated, pending, verified, failed, expired, refunded, and disputed transactions.
- Define idempotency and reconciliation for duplicate, delayed, missing, and out-of-order provider webhooks.
- Define partial/under/overpayments, duplicate transfers, and payment reference matching.
- Ensure refunds are tracked independently from the original payment and only marked complete after provider/bank confirmation.
- Define who can manually verify transfers and approve refunds; at launch Golden is the only admin.
- Confirm gateway support for NGN, settlement account, card processing, transfer proof, webhook signing, refunds, and reconciliation before selecting a provider.

**E. Privacy, legal, and data retention**
- Publish a privacy notice explaining data collected, purposes, retention, sharing with providers, user rights, and contact route.
- Review compliance with applicable Nigerian data-protection requirements before public launch.
- Set retention periods for enquiries, abandoned holds, uploaded transfer receipts, support attachments, access logs, email subscribers, and audit records.
- Define how account deletion requests affect guest bookings, galleries, shared links, marketing subscriptions, and legally retained financial records.
- Obtain explicit marketing consent where required and store consent evidence, source, timestamp, and unsubscribe events.

### P1 — Define before the relevant module is built

**F. Media processing and delivery**
- Define supported image/video formats, maximum file sizes, upload limits, and video duration.
- Choose image resizing/watermarking and video preview/streaming/transcoding approach.
- Define upload retry/resume behaviour for unreliable mobile connections.
- ZIP generation for large galleries should be asynchronous, permission-checked, and time-limited rather than blocking a web request.
- Define storage lifecycle for originals, previews, archives, failed uploads, and deleted content.
- Clarify who uploads final client media and how clients are notified when previews are ready.

**G. Scheduled work and background jobs**
- The platform needs reliable jobs for hold expiry, 24-hour reminders, quotation/promo expiry reminders, scheduled portfolio/announcement publication, gallery archive, email retries, and ZIP generation.
- Choose a durable scheduler/queue and define retries, idempotency, monitoring, and dead-letter/manual recovery. Do not rely on an in-process timer in a serverless deployment.
- Decide how the system behaves when a job is delayed or the provider is unavailable.

**H. Admin operations**
- Define booking status transitions and who may trigger each one.
- Define required fields for enquiries and issue reports, issue categories, priorities, and statuses.
- Define whether admin exports are logged and how exported files are secured and expired.
- Define financial report calculation rules: revenue recognition date, refunds, expenses, outstanding balances, and treatment of unpaid bookings.
- Add admin MFA to the production security review even though it was declined for initial planning; document the risk acceptance if it remains disabled.
- Define backup frequency, restore objectives, and a tested recovery procedure.

**I. Client communications**
- Define email sender domain, templates, delivery-failure handling, retry policy, and message history.
- Distinguish essential transactional messages from optional marketing and general updates.
- Define whether custom group emails are marketing or service messages and enforce consent/unsubscribe rules accordingly.
- Add anti-spam protection and rate limits to public enquiry, review, newsletter, and issue-report forms.

**J. Accessibility and quality**
- Add keyboard navigation, visible focus, semantic headings/forms, accessible validation/error messages, sufficient contrast, and reduced-motion behaviour to acceptance criteria.
- Define supported mobile browsers and a minimum practical device/performance target.
- Test slow networks, low-memory Android devices, interrupted uploads, and poor connectivity.

## 5. Architecture review

The modular-monolith direction is appropriate for the team and current scope. Keep it.

Recommended refinements before implementation:
- Use explicit domain modules and database migrations from the start.
- Keep all privileged actions in server-side services; RLS is a second enforcement layer, not a substitute for application authorisation.
- Use a durable job mechanism for scheduled and retryable work.
- Store money as integer minor units with an explicit currency code; never use floating-point arithmetic for payment totals.
- Store immutable payment events and separate payment transactions from booking status.
- Record the policy version and exact acceptance timestamp on each booking, as already required.
- Use unique provider event IDs and idempotency keys to make payment processing safe under retries.
- Add observability for booking holds, webhook failures, email delivery, background jobs, media upload/ZIP failures, and storage consumption.
- Treat R2 signed URLs as short-lived bearer credentials; minimise lifetime and scope.
- Test Next.js deployment adapter compatibility with the actual features chosen before committing to Cloudflare Workers as the production host.
- Keep Rust out of the critical path until a measured workload justifies a separate service.

## 6. Suggested Stage 1 build order

1. **Foundation:** repository setup, environments, CI, database schema/migrations, auth, RLS, audit primitives, logging.
2. **Business catalogue:** services, packages, extras, prices, portfolio, announcements, enquiries.
3. **Booking and payments:** calendar, atomic holds, policy acceptance, checkout, transfer proof/manual verification, gateway webhooks, receipts, refunds.
4. **Client experience:** guest lookup, accounts, booking history, notifications, issue reports.
5. **GTECH Studio:** dashboard, calendar, clients, booking management, finance, expenses, exports, audit history, notification settings.
6. **Media delivery:** private upload, previews, balance-gated originals, sharing, download/ZIP, revisions, archive/restore.
7. **Launch hardening:** privacy review, accessibility, performance, security tests, backup/restore drill, payment reconciliation and operational runbook.

## 7. Decisions still needed from GTECH

These are the important remaining product decisions; community questions stay deferred to Stage 2.

1. **Payment matching and exceptions:** Define handling for duplicate, underpaid, overpaid, and unmatched transfers, and whether refund or reschedule is offered first when a late payment arrives after the date has been taken.
2. **Media limits:** What are the maximum upload sizes and supported video formats/durations? These can be set by technical defaults after sample files are reviewed.
3. **Privacy and retention:** Golden should approve the privacy notice and retention schedule before launch.

## 8. Audit conclusion

**Planning status: substantially defined, not implementation-ready yet.** The late-payment rule is now confirmed; the remaining P0 and provider-validation items still need resolution before their affected workflows are built.

The existing documents provide a strong foundation. Fix the documentation drift and resolve the P0 payment/booking/privacy decisions before building those flows. The remaining P1 details can be finalised just before their respective modules are implemented, without reopening Stage 2 community scope.


## 9. Official business response review — 8 December 2026

Golden has now completed all 38 questions in the Stage 1 Business Requirements Questionnaire. These responses are authoritative business requirements and supersede conflicting assumptions in earlier sections of this audit.

### Decisions now settled

- Multiple bookings per day are allowed when time slots, services, staff, equipment, and administrator availability permit; the former one-booking-per-day rule is withdrawn.
- Multi-day events reserve all dates in the event period.
- Clients can combine services, choose preferred available time slots, and request fully booked dates through a waitlist/date-request feature. GTECH reviews and confirms the final schedule.
- Bank transfers require a unique booking/payment reference and proof-of-payment upload, but an administrator must verify them. Unmatched payments remain pending/unidentified.
- Duplicate payments and payments above the full booking total are flagged. Refunds or credits require Golden's approval and must be recorded. Golden can manually record cash payments. Supported methods are bank transfer, card, and cash.
- Multiple partial payments can contribute to the 60% deposit, but the full verified deposit must arrive before the original 15-minute hold expires.
- Birthday photography starting prices are Basic ₦20,000, Standard ₦30,000, Premium ₦40,000, Elite ₦55,000, with package-specific inclusions and editable catalogue values. These are not a complete price list for every service.
- Custom quotations, configurable promotion stacking override, per-client promo usage controls, free extras, item-level/general revision requests, and package revision allowances are confirmed.
- Expense tracking, estimated profit reporting, staff account management, future staff dashboards, broad admin email alerts, marketing opt-in/unsubscribe, and future WhatsApp automation are confirmed.
- The official brand direction is black, white, and gold, premium/minimal/cinematic. Business location is New Nyanya, Abuja/Nasarawa axis; domain and business email remain unconfirmed.

### New P0/P1 requirements created by these answers

**P0 — Resource-aware booking engine**
- Replace date uniqueness with conflict detection for time intervals and resource allocations.
- Define service durations, staff skills/availability, equipment requirements, setup/teardown/travel buffers, and capacity rules.
- Multi-service bookings and multi-day events must reserve all relevant time intervals and resources atomically.
- Model client preferred time separately from GTECH's final schedule approval.
- Add waitlist/date-request workflow and administrator-controlled blocked time ranges.

**P0 — Payment reconciliation and approvals**
- Define duplicate-payment refund/credit workflow, approval permissions, client preference capture, and audit trail.
- Define whether approved credits are general account credits or restricted to a specific future booking.
- Define cash receipt/reference evidence and who can record/void cash entries; all manual payment entries require audit history.
- Maintain an unidentified-payment queue and safe matching workflow.

**P1 — Staff/resource scheduling**
- Golden must be able to create, edit, suspend, and manage staff accounts. Staff dashboards are confirmed as a business requirement; define their release phase and exact permissions.
- Resource allocation requires staff/equipment availability and assignment history, even if full staff self-service dashboards are released later.

**P1 — Financial reporting definitions**
- Define revenue recognition, partial payment treatment, refund treatment, unpaid booking treatment, expense dates, and estimated-profit formula before implementing reports.

**P1 — Media and privacy**
- Confirm client permission/opt-out handling before using identifiable client work in public portfolio/promotional material. Golden's portfolio-use right is subject to any different privacy arrangement agreed with the client.
- Confirm upload limits/formats/durations and media-processing/storage budget.
- Approve privacy notice and retention schedule against applicable Nigerian requirements before production launch.

### Scope conflict requiring an explicit decision

Golden requested a community section, and the user has explicitly decided that the full creative community belongs in Stage 2. This is now settled: exclude the social feed, creative social profiles, likes, comments, and community collaboration features from Stage 1. Reviews/testimonials remain a separate Stage 1 feature.

### Remaining questions before implementation

1. Service durations, time-slot definitions, staff skills/availability, equipment requirements, and setup/travel buffers.
2. Whether resource reservations for multi-day events cover full days or specified event time windows.
3. Credit treatment after duplicate payments: general account credit or a named future booking only.
4. Cash payment evidence, receipt numbering, and void/correction process.
5. Full catalogue/pricing for non-birthday services.
6. Media upload limits, formats, video duration, processing, and cost caps.
7. Privacy/portfolio consent, retention schedule, official domain/email, and full contact/address details.
8. Staff self-service dashboard release phase and permissions; the community feed release decision is settled as Stage 2.

**Updated audit conclusion:** The business questionnaire is complete, but the project is not yet implementation-ready. The biggest newly identified blocker is resource-aware scheduling. The previous single-booking-per-day model must be removed from all specs and replaced with atomic time-slot and resource allocation. Provider, privacy, media, and production validation also remain open.


### Release-scope decision — closed

The user has confirmed that the full creative community is Stage 2. Remove this item from the unresolved-decision list. Stage 1 retains reviews/testimonials only; no social feed, creative social profiles, likes, comments, or community collaboration features are to be built for the first release.
