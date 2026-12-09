# GTECH Creative Media — Product Brief

## 1. Product vision

Create a complete digital home for GTECH Creative Media: a connected platform for presenting the brand, running client operations, delivering creative work, and building a network of creatives.

The product must not be limited to a conventional photography website or booking form.

## 2. Business context

GTECH provides creative services including:

- Photography
- Videography
- Cinematography
- Content creation
- Event coverage
- Graphic design

Client discovery and communication currently happen mainly through Instagram, TikTok, and WhatsApp. Enquiries, bookings, payments, and production arrangements are largely handled manually.

## 3. Problems to solve

- Enquiries are spread across several social platforms.
- Booking details, upcoming shoots, and payment status are difficult to track centrally.
- Services, packages, and past work need a stronger presentation.
- Client communication and follow-ups need better organisation.
- Delivered media needs a reliable and private way to reach clients.
- Creatives need better opportunities to discover one another and collaborate.

## 4. Connected product areas

### A. Public experience

- Brand introduction and GTECH story
- Services and package information
- A live public portfolio with category-based photo and video galleries, featured projects, and project detail pages.
- Golden can upload, organise, reorder, publish, unpublish, and feature portfolio media through GTECH Studio.
- Golden can schedule portfolio projects or media to publish automatically at a selected future date and time, and edit or cancel scheduled publication before it goes live.
- Portfolio uploads must be optimised for mobile performance while preserving appropriate display quality.
- A public announcements section for promotions, upcoming events, new services, and important updates.
- Visitors can subscribe to GTECH updates by email to receive news, announcements, and promotions, with a clear unsubscribe option. Golden can manage the subscriber list and campaigns through GTECH Studio.
- Clients can manage optional email preferences, including promotional offers, newsletters, and general updates. Essential transactional messages—such as booking confirmations, payment receipts, payment/balance notices, shoot reminders, and delivery or security messages—remain enabled where needed to fulfil the service and protect the account. Marketing consent and unsubscribe choices must be recorded and respected.
- Golden can create, edit, schedule, publish, and unpublish announcements through GTECH Studio.
- Golden can send custom email messages to individual clients or selected client groups from GTECH Studio. Include safeguards against accidental bulk sends, clear recipient selection, and a record of sent messages.
- Team and collaborator information
- Contact channels and frequently asked questions
- A contact/enquiry form for visitors who are not ready to book, with submissions delivered to Golden's email and retained in GTECH Studio for follow-up.
- Booking and enquiry entry points

### B. Client and member experience

- Optional account registration and sign-in; clients may also complete bookings as guests.
- Registered clients sign in using email and password. Provide a secure email-based password-reset flow. Guest booking remains available without an account.
- The public website, services, packages, portfolio, announcements, testimonials, and contact information are browsable without creating an account. Registration is only required for features that genuinely need a user identity.
- Booking history and status
- Payment status and shoot details
- Updates and notifications
- Provide a client notification centre that brings together booking, payment, gallery, and support-report updates. Clients can mark notifications as read; essential updates remain available in the notification history even if an email is missed.
- Clients can report issues related to bookings, payments, or delivered media from their dashboard and track the status of each report. Golden can review, respond to, and manage reports in GTECH Studio.
- Clients can attach screenshots or supporting files to issue reports. Restrict allowed file types and file sizes, validate uploads server-side, scan or safely process files where supported, and store attachments privately with access limited to the client and authorised GTECH staff.
- Email clients whenever Golden updates an issue report, including a status change or response. The email should link back to the report in the client's dashboard without exposing sensitive details in the message.
- Private galleries for delivered photos and videos
- Record private-gallery access events so Golden can see which client or authorised guest accessed a gallery and when. Show relevant access history in GTECH Studio while minimising the collection and retention of personal/device data.
- Clients can create secure share links for their private galleries to share previews or delivered work with family and friends. Links must be access-controlled, time-limited, and revocable by the client or Golden; access events should identify shared-link access where possible.
- When creating a shared gallery link, the client or Golden can choose **view only** or **view and download** permissions. Enforce the selected permission for every file and ZIP-download route, not merely by hiding download controls in the interface.

- Clients can request account deletion and deletion of eligible personal data. The process must explain that certain transaction, invoice, payment, and booking records may need to be retained for legal, accounting, fraud-prevention, or dispute-resolution purposes. Where full deletion is not permitted, personal data should be deleted or anonymised where possible, and the client should be told what must be retained and why.

### C. GTECH Studio (administration)

- Golden is the sole administrator at launch.
- Two-factor authentication is not required for the initial launch, per the current product decision. Protect the admin account with a strong password, secure password recovery, rate limiting, and login monitoring; revisit 2FA if the platform or risk profile grows.
- The system should allow Golden to add staff accounts with assigned permissions when GTECH builds its team.
- When staff accounts are introduced, Golden can assign issue reports to specific staff members. Assignment changes and handling history must be recorded in the administrative audit log.
- Golden retains full administrative control. Future staff accounts must use role-based, least-privilege permissions so each team member can access only the areas needed for their work.
- Booking review, approval, and status management
- Client records and communication context
- Maintain a protected audit log of important administrative actions, including booking changes, payment verification, refund processing, client-record edits, permission changes, and data exports. Each entry records the actor, action, affected record, and timestamp; ordinary admin users cannot alter or delete audit entries.
- Golden can export client lists and booking records in CSV and Excel-compatible formats for backup and offline use. Exports must respect admin permissions and avoid exposing unnecessary sensitive data.
- Payment tracking
- Service and package management
- Portfolio and media management
- Announcement publishing
- A GTECH Studio overview dashboard showing today's shoots, upcoming bookings, pending payments, new enquiries, and recent activity, with clear links to the relevant records.
- Provide a separate GTECH Studio notification centre for Golden (and authorised staff when staff accounts are introduced), covering new bookings, enquiries, payments, cancellation requests, issue reports, and other operational updates. Notifications should link to the relevant admin record, support read/unread status, and complement rather than replace email alerts.
- Golden can choose which operational events trigger email alerts from GTECH Studio, with clear per-event controls. In-app admin notifications remain available independently of email-alert preferences; essential security and account messages must not be disabled by operational alert settings.
- When staff accounts are introduced, Golden can configure notification preferences separately for each staff member, including which relevant operational events they receive in-app and by email. Preferences must respect the staff member's role and permissions; essential security and account messages remain mandatory. Staff members can also manage their own notification preferences; Golden retains the ability to set or override organisation-level defaults and enforce mandatory notifications.
- Operational statistics and reporting

### D. Creative community (Stage 2 — excluded from Stage 1 launch)

- Profiles for photographers, models, videographers, designers, content creators, and brands
- Sharing creative work and projects
- Likes and comments
- Discovering other creatives
- Challenges, activities, and announcements
- Collaboration opportunities

The full creative community is explicitly deferred to Stage 2 and is excluded from the Stage 1 launch scope. Stage 2 includes creative profiles, community feed, project sharing, likes, comments, discovery, collaboration opportunities, and moderation. Stage 1 reviews and testimonials remain separate and are not a social feed.

## 5. Booking, policy, payment, and delivery requirements

### Booking and availability

- Clients may book as guests; account registration is optional.
- A client selects a service/package, any available extras, and a preferred date.
- If a client changes the selected date during an active hold, release the old date immediately and attempt to place a hold on the newly selected date. The new date must pass a fresh availability check; the old date is not kept reserved.
- A date change does not restart or extend the original 15-minute hold. The new hold expires at the original hold's deadline. If the new date is unavailable, no new hold is created and the client must select another available date.
- GTECH allows multiple bookings on the same business date when time-slot capacity, assigned staff, required equipment, service combinations, and administrator availability rules permit. Availability must be enforced atomically across overlapping bookings and resource allocations. Africa/Lagos (WAT) is the authoritative business timezone.
- Before payment, the system checks whether the selected date is booked, blocked, or temporarily held.
- If available, the system places a **15-minute temporary hold** while the client pays the required deposit.
- A booking is confirmed only after the required 60% deposit has been successfully verified.
- If payment fails or the 15-minute hold expires without verified payment, the hold is released and the date becomes available again.
- A payment verified after the hold expires must trigger a fresh availability check. If the date is still available and not blocked or held by another client, the booking may be confirmed after the verified deposit is matched to the booking.
- If the date has since been confirmed for another client or is otherwise unavailable, the late payment must not displace that booking. Flag the payment for Golden's manual resolution; the client must contact GTECH to arrange a refund or reschedule. Golden handles the outcome in line with the official policy and records the action.
- Availability checks, holds, late-payment rechecks, and booking confirmation must be atomic to prevent two clients from reserving the same date.
- Africa/Lagos (WAT, UTC+1) is the authoritative timezone for booking dates, calendar-day uniqueness, the 15-minute hold deadline, 24-hour shoot reminders, quotation and promotion expiry, and scheduled portfolio/announcement publishing. Display dates and times clearly in this timezone.
- Golden can manually block dates when GTECH is unavailable.
- Golden can move a confirmed booking to another date from GTECH Studio. The destination date must pass the same atomic availability checks as a new booking; the original date is released only when the change is successfully committed. Notify the client of the approved date change by email and in-app notification where available, and record the actor, previous date, new date, reason, and timestamp in the protected audit log. The change must never create a double booking.
- Golden can move a confirmed booking to another date from GTECH Studio. The new date must pass an atomic availability check against confirmed bookings, active holds, and blocked dates. The move must be recorded in the protected audit log with the administrator, original date, new date, timestamp, and reason. Notify the client of the approved change by email and in-app notification where available. The original date is released only when the move succeeds; a failed move leaves the original booking unchanged. The move must not alter recorded payments or the policy acceptance history.
- GTECH Studio includes monthly, weekly, and daily calendar views for bookings, holds, blocked dates, and relevant deadlines.

### Official booking and cancellation policy

Golden supplied the official GTECH Creative Media Booking & Cancellation Policy. It is the source of truth where it differs from earlier planning discussions.

- A **60% upfront deposit** is required to confirm every booking.
- The deposit is **non-refundable** once payment has been made and the booking confirmed. A client cancellation does not automatically qualify for a deposit refund.
- Clients who need to reschedule must contact GTECH at least **72 hours before** the scheduled session. Rescheduling is subject to GTECH availability and must be approved by GTECH. A new date is not confirmed until approved.
- If GTECH cannot fulfil a confirmed booking and no suitable alternative date can be agreed, the client is entitled to a **full refund of all payments made**. The client may instead choose to reschedule by mutual agreement.
- The remaining **40% balance must be paid before final edited deliverables are released**.
- The platform must display the full policy during booking and require an unchecked-by-default acknowledgement checkbox before payment can proceed.
- Record the client's policy acceptance against the booking, including the policy version and acceptance timestamp.
- Clients contact Golden/GTECH directly for cancellation requests. The platform does not automatically cancel bookings or issue refunds; Golden handles the decision and any refund process.

### Pricing, quotations, and promotions

- The standard payment split is 60% deposit and 40% balance.
- Prices and payments are in **Nigerian naira (₦)**.
- The system calculates the deposit and balance from the selected package and any approved extras.
- Clients can add optional extras during booking.
- Golden can create custom packages and quotations, set quotation expiry dates, and allow clients to accept and pay the 60% deposit through the platform.
- Golden can create promo codes with validity periods and usage limits, restrict them to selected packages/services, and offer either discounts or free extras.
- Clients receive reminders before quotations and promotional offers expire.

### Payments and finance

- Launch payment methods: **bank transfer, debit card, and cash**. Bank transfers require a unique booking/payment reference and proof-of-payment upload; uploads are evidence only and do not verify payment. Golden manually verifies bank transfers. Golden can manually record cash payments and issue payment records.
- KoraPay and Flutterwave are candidate payment providers to evaluate; the provider has not yet been selected.
- Support automatic payment verification through the gateway and manual bank-transfer verification by Golden.
- Clients can upload bank-transfer receipts as proof of payment. Manual verification must be recorded in an admin audit trail.
- If a verified bank transfer is below the required 60% deposit, record it as a partial payment and leave the booking unconfirmed. The client may pay the outstanding deposit difference; the booking is confirmed only when the full required deposit has been received and verified. Any active hold continues to its original deadline and is not extended by a partial payment. If the hold expires before the full deposit is verified, release the date; a later top-up triggers a fresh atomic availability check before confirmation. If the date is no longer available, flag the payment for Golden to resolve with the client. Never treat an underpayment as a confirmed booking.
- Clients may pay more than the required 60% deposit. Once the minimum deposit is verified, the booking can be confirmed; any additional amount received is automatically applied to the booking's outstanding balance, reducing it accordingly. Record the full amount and each payment event, and recalculate the remaining balance. If the client wants an amount above the full booking total handled differently, they must contact Golden/admin; the platform must not automatically refund or create a separate credit.
- A 15-minute checkout hold expires independently of bank-transfer processing time. A transfer verified after expiry is not automatically rejected: recheck the date atomically and confirm the booking only if it remains available. If the date is no longer available, flag the verified payment for Golden; the client contacts GTECH to arrange a refund or reschedule. Never double-book or take an existing confirmed booking away from another client.
- Send booking confirmations, payment receipts, shoot reminders, balance reminders, and media-delivery notifications by email using a free-tier email provider (Resend is the current preferred option, subject to account limits and deliverability).
- Automatically email clients a shoot reminder **24 hours before** their scheduled session. The reminder should include the session date/time and relevant booking details.
- Notify Golden by email when a new booking, enquiry, cancellation request, or payment is received. These operational alerts should include enough context to identify the item and link back to the relevant GTECH Studio record.
- At launch, WhatsApp is a direct WhatsApp Business contact link for client-initiated communication with Golden. Do not depend on the paid WhatsApp Business Platform/API for automated messages in the zero-budget launch.
- Keep the notification architecture extensible so automated WhatsApp messaging can be added later when the budget allows.
- Clients can download PDF invoices showing package, extras, total, deposit, outstanding balance, and payment history.
- GTECH Studio includes financial reporting for revenue, expenses, outstanding balances, and bookings, with date filters and PDF export.
- Golden can manually record expenses with category, amount, date, description, and supporting receipt/proof.

### Media storage and cost approach

- Use **Cloudflare R2** as the preferred object-storage option for client photos, videos, watermarked previews, and archived media.
- Start on the available free allowance/lowest-cost configuration; monitor usage and storage/egress costs.
- Upgrade capacity or plan only when GTECH has revenue to support it.
- Keep storage access private by default. Use time-limited or otherwise access-controlled delivery links; never expose raw storage credentials or unrestricted bucket access to clients.
- Confirm current pricing, free-tier limits, file-size constraints, and expected delivery bandwidth before production launch.

### Media previews, delivery, and archive

- After the shoot and editing are complete, clients can view watermarked previews.
- The remaining 40% balance must be paid and verified before original/full-quality files are unlocked.
- Clients can download individual files or the complete gallery as a ZIP.
- Guest clients receive a private gallery link through email or WhatsApp, protected by a verification code.
- Private gallery access remains active for **30 days after final delivery**.
- After that access period, media is archived rather than deleted.
- Clients can request access to archived media; Golden must approve the request before access is restored.
- Clients can view booking, payment, and media-delivery status.
- Clients can submit edit or revision requests against delivered photo/video items from their private gallery. Golden can set the allowed revision limit and manage each request's status; the platform must show clients how many revisions remain and retain the request history.
- Golden can charge for revision requests beyond the included limit. Any additional fee must be disclosed to the client and explicitly approved before payment is requested or work begins; record the agreed amount and payment status against the revision request.

### Reviews and communication

- Client communication remains on WhatsApp for the initial release; no built-in chat is required at launch.
- Clients can submit a rating and review after a completed shoot.
- Reviews require Golden's approval before appearing publicly.
- Display approved client reviews publicly, and let Golden handpick featured testimonials for prominent placement on the homepage. Keep featured testimonials linked to their approved review records.

### Deferred operations

- Equipment and inventory management is deferred to a later stage.
- Staff account creation and management are required in the platform's administration design. Individual staff dashboards, schedules, assignments, responsibilities, deadlines, and task updates are confirmed business requirements; phase their delivery deliberately based on launch staffing and operational readiness.
- Golden is the sole administrator at launch; future staff accounts and permissions will be added when needed.

## 6. Experience and approved visual direction

GTECH selected the cinematic dark concept shown in the approved homepage mockup.

### Visual language

- Near-black and deep charcoal foundations
- Dramatic red lighting and restrained red accents
- Gold/yellow for primary calls to action and important highlights
- White typography for strong contrast
- Frosted-glass navigation, floating panels, and layered surfaces
- Large, cinematic photography and video-led storytelling
- Bold, editorial typography and clear content hierarchy

The GTECH logo and brand identity should remain prominent. The reference mockup is the visual direction, not a requirement to copy every desktop layout literally.

### Interaction language

The platform should feel responsive and tactile, not like a static template.

- Clear feedback on taps, clicks, and form actions
- Thoughtful hover states on pointer devices
- Smooth transitions and restrained motion
- Responsive galleries and media previews
- Layered surfaces and glass-style effects where they improve clarity
- Mobile-first interaction patterns that translate the visual direction to touch screens
- Strong performance on everyday mobile devices
- Accessibility, readable contrast, and reduced-motion support

The selected mockup is a desktop visual reference. Mobile and tablet layouts must be deliberately designed rather than compressed versions of the desktop screen.

## 6A. Launch language

- Stage 1 launches in **English only**.
- Keep the product structure extensible so additional languages can be introduced later if GTECH expands.

## 7. Delivery priorities

1. Establish the public brand experience and core business workflows.
2. Add client accounts, booking visibility, and private media delivery.
3. Stage 2: expand into creative profiles, discovery, community interaction, and collaboration.
4. Add further automation, notifications, loyalty, and analytics as requirements become clear.

See [ROADMAP.md](ROADMAP.md) for the staged plan.

## 8. Remaining decisions and validation

The following remain open for Stage 1 and are tracked in [STAGE_1_AUDIT.md](STAGE_1_AUDIT.md):

- Handling of duplicate, underpaid, overpaid, or unmatched transfers (late-payment behaviour is now defined)
- Payment provider selection and production account/webhook verification
- Guest booking identity, secure lookup, and gallery-access recovery details
- Media upload limits, supported formats, processing, and large-gallery ZIP handling
- Privacy notice, data-retention schedule, and applicable legal review
- Production hosting compatibility, service quotas, backups, and operating costs
- Final responsive layouts, detailed design tokens, and approved production brand assets

The following are already confirmed and should not be treated as open decisions: 60% deposit / 40% balance, official cancellation and rescheduling policy, bank transfer and debit card as intended launch methods, private media delivery and archive requirements, client/admin notification centres, Golden's configurable email alerts, and least-privilege future staff access.

Stage 2 community decisions—including moderation details and collaboration application/messaging behaviour—will be addressed during Stage 2 planning.

## 9. Product quality bar

The platform should be cohesive, secure, reliable, easy to use, and genuinely useful to GTECH's daily operations. Visual polish must support working features, not substitute for them.


## 9. Official business responses — 8 December 2026

Golden's completed **Stage 1 — Business Requirements Questionnaire** is the authoritative source for the additional business decisions below. Where older planning text conflicts with these responses, this section and Golden's official booking policy take precedence.

### Booking capacity and scheduling

- Multiple bookings may occur on the same Africa/Lagos business date when service schedules, time slots, staff, equipment, and administrator-defined availability permit.
- Multi-day events reserve only the agreed event time windows on each date, not automatically the full day. Capture a separate schedule for each event day, including date, location, services, and expected time window. Golden may manually block an entire day when required.
- Clients may combine multiple available services in one booking.
- Clients select a preferred date and available time slot; GTECH reviews and confirms the final schedule.
- Provide a waitlist/date-request flow for fully booked dates.
- Golden can block dates and time slots. Availability must account for overlapping time slots and resource capacity, not just date-level uniqueness.

### Payment exceptions and cash

- Bank transfers require a unique booking/payment reference and proof-of-payment upload. An uploaded receipt is not proof of verification; an administrator must verify the transfer.
- Duplicate payments are flagged for Golden. Subject to Golden's approval and the client's preference, the excess may be refunded or credited towards another booking. Any credit must be explicitly approved and recorded; do not silently create automatic credit.
- Unmatched payments remain unidentified/pending verification and must never be automatically assigned to a booking.
- Payments above the full booking total are flagged for manual handling. Golden approves any refund or credit after verification.
- Supported methods are bank transfer, debit card, and cash. Golden can manually record cash payments and generate payment records.
- Clients may make multiple payments towards the 60% deposit, provided the full required amount is received and verified before the original 15-minute hold expires. The hold is not extended by partial payments.

### Services, packages, revisions, and media conditions

- Birthday and celebration photography starting packages (latest management-approved schedule): Basic ₦15,000; Standard ₦25,000; Premium ₦35,000; Elite ₦50,000. These supersede the earlier indicative birthday prices. Golden can edit prices, inclusions, availability, and package details in the admin dashboard.
- Golden can create personalised quotations and packages for weddings, birthdays, corporate events, brand shoots, outdoor sessions, and other projects, including custom services, deliverables, prices, and payment arrangements. Preserve a price/terms snapshot when the client accepts.
- Only one promotional discount applies by default; Golden can explicitly override this. Promo codes support configurable per-client reuse, overall usage limits, package/service restrictions, discounts, and free extras.
- Clients can request revisions per individual media item or submit general project feedback. Basic and Standard include one revision round; Premium and Elite include two. Included revisions cover reasonable adjustments within the original agreement, not entirely new edits or out-of-scope changes. Golden sets additional revision fees and communicates them before approval/payment.
- Final media is delivered digitally through private galleries/download links. Raw unedited files are excluded unless explicitly included or separately agreed and paid for. Delivery timelines depend on service/package. GTECH may use selected work for portfolio/promotional purposes subject to a client's agreed privacy arrangement; obtain and record the appropriate client permission/opt-out before publishing identifiable client work.

### Business records, finance, and staff

- Retain client/contact details, booking and service history, payment references, invoices/receipts, contracts/quotations, delivery records, revision requests/feedback, and staff/operational records in accordance with applicable Nigerian legal requirements and an approved retention schedule.
- Golden can create, edit, suspend, and manage staff accounts without developer involvement. Staff dashboards are required as the team grows, with role-appropriate schedules, assignments, responsibilities, deadlines, and task updates.
- Expense tracking covers transport, equipment rental/maintenance, internet/subscriptions, staff payments, production, location/logistics, and other operating costs.
- Financial reporting includes revenue, verified payments, outstanding balances, expenses, estimated profit, refunds, and additional payments, with project and date/month/year filters. Define report formulas and recognition rules before implementation.

### Communications and launch content

- Golden requests admin alerts for new bookings, received/failed/incomplete payments, enquiries, cancellation and rescheduling requests, issue reports, gallery activity, revision requests, overpayments, upcoming bookings, and new client registrations.
- Automated WhatsApp notifications are a future upgrade, not a zero-budget launch dependency. Email marketing is permitted only for clients who explicitly opt in, with unsubscribe support.
- Domain and professional business email are not yet confirmed. Business phone, WhatsApp, email, and full address must be editable. Current stated business location: New Nyanya, Abuja/Nasarawa axis, Nigeria.
- Use the approved GTECH logo and the black/white/gold premium cinematic identity. Portfolio categories include portraits, birthdays, weddings, events, brands, fashion, and videography; Golden manages portfolio content through GTECH Studio.

### Community scope conflict

**Decision confirmed:** the full creative community is Stage 2 and is excluded from the Stage 1 launch. Stage 1 includes only the separately approved reviews/testimonials feature. Stage 2 community functionality will require its own scope, moderation rules, privacy controls, abuse reporting, and budget review.

### Still requiring confirmation or validation

- Whether bookings reserve staff/equipment for the entire requested duration and how travel/setup/buffer time is represented.
- Exact available time-slot rules, service durations, resource requirements, and who is qualified/available for each service.
- Full pricing/catalogue for services beyond the four birthday photography starting packages.
- Whether the duplicate-payment credit option means a reusable client account credit or a credit restricted to a named future booking; require Golden's approval and a full audit trail either way.
- Payment provider, business settlement account, fee treatment, and cash-payment evidence requirements.
- Supported upload formats, file-size limits, video duration, processing and storage cost limits.
- Domain, official email, full business address/contact details, privacy notice approval, and retention schedule.


### Release-scope decision — confirmed

The user has explicitly approved keeping the full creative community in **Stage 2**. Do not build or include a community feed, creative social profiles, likes, comments, or community collaboration features in the Stage 1 release. Keep only Stage 1 reviews and testimonials.


## 10. Final management requirements — 9 December 2026

Golden's completed **85-question Final Outstanding Business Requirements** and final management confirmation are the current authoritative business baseline. These responses supersede earlier questionnaire assumptions and draft prices wherever they differ. The separate user-approved release decision remains authoritative: the full creative community is Stage 2, even though Golden's proposed Priority 1 list mentions a community section.

### Service catalogue and approved starting prices

All catalogue content, prices, packages, add-ons, taxes, availability, and policies must be editable by authorised administrators without redevelopment wherever practical. Golden is the final approver of custom quotations.

| Service | Starting packages / prices |
|---|---|
| Weddings | Basic ₦250,000; Standard ₦350,000; Premium ₦480,000; Elite ₦650,000+ |
| Birthdays and celebrations | Basic ₦15,000; Standard ₦25,000; Premium ₦35,000; Elite ₦50,000 |
| Corporate events | Basic ₦100,000; Standard ₦180,000; Premium ₦300,000; Elite ₦450,000+ |
| Brand/product photography | Basic ₦30,000; Standard ₦50,000; Premium ₦85,000; Elite ₦150,000+ |
| Outdoor photography | Basic ₦20,000; Standard ₦30,000; Premium ₦45,000; Elite ₦65,000+ |
| Videography/cinematography | Basic ₦40,000; Standard ₦75,000; Premium ₦120,000; Elite ₦200,000+ |
| Content creation | Basic ₦30,000; Standard ₦60,000; Premium ₦100,000; Elite ₦180,000+ |
| Graphic design | Basic flyer ₦5,000; premium flyer ₦10,000; social bundle ₦25,000; brand identity ₦50,000; complete branding ₦100,000+ |

Prices are starting points, not fixed final quotations. Final price may depend on location/travel, duration, event size, equipment, team size, product quantity, styling, creative direction, deliverables, and complexity. Catalogue supports add-ons such as extra edited images, outfits/setups, shooting hours, highlight videos, reels, raw files where agreed, extra locations, prints/albums, and express delivery. Physical products are also supported as optional paid extras. Service/package activation, deactivation, hiding, and editing must not require deletion.

### Booking and scheduling — confirmed business rules

- Client-facing availability is live and shows only slots that pass availability checks.
- Every booking remains subject to Golden's administrative approval before it becomes officially confirmed, including where payment has been received. Golden can approve, reject, or adjust bookings and override recommendations.
- Clients may edit preferred date/time while a booking is pending. When GTECH proposes an alternative slot, the client has 24 hours to accept; Golden can extend that deadline.
- If a client does not respond to confirmation requests, send reminders. After 48 hours without a response, the pending booking may expire/cancel automatically; Golden can extend the response period.
- Multi-service requests for the same event are grouped into one project, booking reference, combined quotation, and invoice, while retaining visible itemised service costs.
- Multi-day bookings reserve specific agreed event time windows per day, not full days by default. Clients supply each day's date, location, requested services, and expected time window. Golden may block whole days manually.
- Golden sets default service durations. The system may estimate duration from service, package, and event details; Golden can adjust the final duration for each booking.
- Preparation, teardown, and travel buffers are configurable per service.
- System recommends qualified staff based on skills, availability, and workload; Golden approves assignments. It checks equipment availability and suggests suitable equipment; Golden approves equipment assignments.
- Resource conflict checks must include time overlap, staff, equipment, service combinations, workload/capacity, buffers, and administrator blocks. Holds and confirmation must be atomic.
- Fully booked date requests must support both a waitlist and a request for Golden's manual review. Notify the client/GTECH when availability changes; Golden approves before confirmation.
- Urgent/same-day requests are allowed subject to availability and Golden approval; a 20–30% urgency surcharge may apply at Golden's discretion and must be quoted before acceptance.
- Late arrival does not automatically extend coverage. Client-requested or event-driven overtime requires Golden's approval and an agreed additional charge before coverage, except exceptional circumstances.
- Golden's final schedule is authoritative.

### Payment, finance, and commercial policy

- Supported methods: bank transfer, debit card, and cash. Bank-transfer proof is evidence only; Golden verifies the payment. Every cash payment is recorded and generates an official receipt.
- Payment fees are preferably absorbed by GTECH and recorded as an operational expense. Any alternative client charge must be disclosed before payment and comply with provider rules.
- Generate an invoice before payment, receipt after payment, and updated invoice when balances or additional charges change. PDF invoice includes GTECH logo/contact details, invoice number, client/project, itemised services, total, 60% deposit, paid amount, outstanding amount, references, and applicable tax details.
- Golden can approve instalment arrangements after the deposit; full outstanding balance must be settled and verified before final media delivery.
- If the remaining balance is not paid by the agreed deadline, allow seven calendar days' grace. After that, the project may be put on hold and delivery remains suspended until payment. Golden may grant and document extensions with a new deadline.
- Standard 60% deposit remains non-refundable after confirmation, subject to Golden's discretionary exception. If GTECH cancels, offer full refund of all payments or rescheduling at no additional booking charge.
- Rescheduling under 72 hours is at Golden's discretion; Golden may approve, reject, or charge a fee. Client cancellation/reschedule requests are submitted through the dashboard and require GTECH approval.
- Duplicate/excess payments require Golden review and approval. Client may choose refund, reusable account credit, or allocation to another confirmed booking. Record approval and transaction trail; never silently create credit.
- Golden may initiate gateway refunds where supported or record an externally processed refund with proof.
- Payment processing and VAT/tax settings must be configurable. GTECH's current VAT registration/collection status must be confirmed before production invoices are enabled.
- Promotions have activation/expiry dates and usage limits; can target clients, services, packages, campaigns, or corporate partnerships; can discount full bookings or selected services or offer free extras subject to capacity. Discount stacking is disabled by default and controlled by Golden.
- Custom quotations include expiry, itemised services/extras, terms, and Golden approval. Accepted quote and price/terms snapshot must be retained.
- Finance must account for client payments, balances, refunds, discounts, expenses, equipment rental, staff payments, transport, project costs, and profit. Detailed reporting, payroll, and commissions are later-phase capabilities, but the data model should support them.

### Client, staff, project, and operations

- Client dashboard includes booking history/upcoming bookings, invoices, payment records, project progress, completed projects, delivered galleries, reviews, and complaints. Clients may update basic personal details, download invoices/receipts, and submit cancellation/rescheduling requests for approval.
- Inactive accounts are reviewed after 24 months, subject to legal/accounting retention. Account deletion/anonymisation must respect applicable Nigerian data protection requirements.
- Email is the initial notification channel. WhatsApp automation is deferred; direct WhatsApp contact link is available at launch. Golden can send individual messages and targeted announcements with safeguards and history. Essential transactional messages remain enabled; promotional email is opt-in.
- Staff roles include Creative Director/Admin, photography, videography/cinematography, editing, graphic design, content creation, production assistants, and project coordinators. Roles may be freelancers or project-based and must be configurable.
- Golden can create, edit, suspend, and manage staff accounts and permissions. Staff see only assigned/relevant information. Permissions are configurable by function; finance access is restricted. Golden approves staff leave and availability changes.
- Staff can update tasks (Pending, In Progress, Under Review, Completed, On Hold), report equipment issues, and access assigned project instructions/deadlines.
- Every confirmed booking creates a project reference. Project stages: Booking Confirmed, Awaiting Event, Shoot in Progress, Editing in Progress, Awaiting Client Review, Final Delivery, Completed, Archived.
- Golden's admin dashboard should surface bookings by status, revenue, outstanding payments, upcoming events, staff assignments, equipment availability, enquiries, and recent activity.
- Portfolio content is managed by Golden, organised by service category, and only approved brand assets are used.
- Complaints have statuses Received, Under Review, Awaiting Client, In Progress, Resolved, Closed; Golden is final escalation authority. Clients can request reopening; Golden assigns staff and monitors progress.
- Reviews are allowed only after completed/verified bookings. Golden approves/moderates, may publicly respond, and approved reviews display by default subject to moderation.
- Golden can restrict/block a client from future bookings with an internal reason; restriction is reversible.
- Loyalty/referral programme is desired for a later phase, including returning-client offers, birthday offers, referral rewards, priority booking, complimentary extras, and exclusive packages.
- Analytics should eventually report popular services, booking trends, returning clients, revenue, and project performance.

### Media delivery, consent, and privacy

- Standard delivery estimates: birthday 3–5 working days; outdoor 3–5; corporate 5–7; brand/product 5–7; event photography 5–10; wedding photography 14–21; videography 7–14; cinematography 7–21; graphic design 2–5; social content as agreed per project. Golden can override a project's deadline.
- Clients have seven calendar days after completed delivery to request included revisions. Additional revisions are chargeable. Preview approval is supported where applicable; clients may request removal of specific items before final approval.
- Private gallery remains available for 30 days after delivery; Golden may extend. Restoration of archived galleries depends on file availability and may incur a fee. Gallery permissions, password protection, download access, and expiry are controlled by Golden.
- Obtain explicit consent before promotional use. Consent is separate for website portfolio, Instagram/TikTok, and paid advertisements/campaigns. Clients can withdraw consent; stop future use and remove from channels under GTECH's control within a reasonable period, subject to legal obligations. Private bookings are excluded from promotional use unless separately authorised.
- For minors, obtain parent/legal guardian consent before the session.
- Private residential address need not be displayed. A public business address/service-area description may be added later. Official phone, WhatsApp, email, domain, registration/tax details remain to be supplied/confirmed by Golden. Website must support custom domain and professional email integration.
- Business logo is primary identity; only approved logo variants, brand colours, typography, graphics, portfolio photos, video previews, and social assets are used.

### Management-approved phased delivery

**Priority 1 — initial launch:** professional public website and client accounts; editable service catalogue/pricing; portfolio; online booking and approval/scheduling; 60% deposit payments; invoices/receipts; client dashboard; project management; admin dashboard; basic staff management; email notifications; Stage 1 reviews/testimonials.

**Priority 2 — subsequent development:** advanced financial reporting; equipment management UI; staff payroll/commissions; promotions and loyalty campaigns; advanced analytics; WhatsApp automation; advanced gallery management; automated refunds where supported; advanced client communication tools.

Priority 2 features should be anticipated in the architecture/data model where reasonable, but not allowed to delay Priority 1. Equipment availability checks and assignments remain necessary for correct resource-aware scheduling even if the richer equipment inventory/maintenance management interface is Priority 2.

**Community release override:** Golden's Priority 1 list mentions a community section. The user's explicit product decision keeps the full creative community (profiles, feed, likes, comments, discovery, collaboration, moderation) in Stage 2. It is not part of the initial launch. Stage 1 reviews/testimonials remain in scope.

### Confirmed business details and outstanding launch inputs

- Business: GTECH Creative Media; currency NGN (₦); stated service area New Nyanya / Abuja–Nasarawa axis.
- Official social links: Instagram @gtech_creatives1; TikTok @Gtechcreatives1.
- Official phone, WhatsApp, business email, domain, public address/service-area wording, business registration details, and VAT/tax status must be confirmed by Golden before launch.
- Private residential address is not required for public display.
- Golden is Creative Director and final management authority. Routine prices, services, packages, policies, permissions, and operating settings should be editable in GTECH Studio wherever practical.
