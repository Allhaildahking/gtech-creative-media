# GTECH Creative Media — Stage 1 Requirements and Readiness Audit

**Audit updated:** 9 December 2026  
**Business authority:** Golden, Creative Director  
**Currency:** Nigerian naira (₦)  
**Status:** Business discovery complete; technical validation and implementation readiness work remain.

This audit reconciles the initial product discovery, earlier business questionnaire, subsequent scheduling decisions, and Golden's completed 85-question Final Outstanding Business Requirements response. The latest management response supersedes earlier assumptions where it differs. The user's explicit release decision that the full creative community belongs in Stage 2 remains controlling where Golden's proposed Priority 1 list mentions community.

## 1. Executive summary

GTECH needs a digital home and operating platform, not a static photography website. The core launch must support public discovery, editable services and pricing, live resource-aware booking, Golden's approval, deposits and payment records, client accounts, project tracking, basic staff management, private media delivery, and day-to-day administration.

Golden's 85-question business response is complete. Do not reopen the broad business questionnaire. Remaining work consists of:
- technical architecture and implementation detail;
- payment, email, hosting, and storage provider validation;
- launch inputs Golden still needs to supply (contact details, domain, registration/tax status, privacy approval);
- detailed media constraints and operating-cost limits;
- acceptance criteria, security review, and production readiness.

## 2. Release scope

### Priority 1 — initial launch
- Professional public website and client accounts.
- Editable service catalogue, package pricing, add-ons, portfolio and enquiries.
- Live booking availability and resource-aware scheduling.
- Golden's approval before every booking becomes officially confirmed.
- 60% deposit/payment workflow, invoices and receipts.
- Client dashboard and project progress.
- Admin overview dashboard and basic staff management.
- Email notifications.
- Reviews and testimonials.

### Priority 2 — subsequent development
- Advanced financial reporting.
- Full equipment inventory, maintenance and asset-management interface.
- Staff payroll and commissions.
- Promotional campaigns, loyalty and referral rewards.
- Advanced analytics.
- Automated WhatsApp messaging.
- Advanced gallery management.
- Gateway-integrated refunds where supported.
- Advanced client communication tools.

Priority 2 capabilities should be anticipated in the architecture and data model where practical, but must not delay the core launch. Equipment availability checks and basic equipment assignment are still required in Priority 1 to make scheduling truthful.

### Stage 2 — creative community
The full creative community is explicitly Stage 2: creative profiles, social feed, project sharing, likes/reactions, comments, discovery, collaboration, and moderation. Golden's mention of a community section in his proposed Priority 1 list does not override the user's explicit Stage 2 decision. Stage 1 reviews and testimonials remain separate and in scope.

## 3. Confirmed business and catalogue requirements

GTECH offers photography/portrait sessions, birthday and celebration photography, wedding and event photography/videography, outdoor photography, corporate/professional photography, brand/product photography, cinematography/promotional video, social content creation, behind-the-scenes coverage, graphic design/branding, and personal/business promotional content.

Approved editable starting prices:

| Service | Starting prices |
|---|---|
| Weddings | Basic ₦250,000; Standard ₦350,000; Premium ₦480,000; Elite ₦650,000+ |
| Birthdays/celebrations | Basic ₦15,000; Standard ₦25,000; Premium ₦35,000; Elite ₦50,000 |
| Corporate events | Basic ₦100,000; Standard ₦180,000; Premium ₦300,000; Elite ₦450,000+ |
| Brand/product photography | Basic ₦30,000; Standard ₦50,000; Premium ₦85,000; Elite ₦150,000+ |
| Outdoor photography | Basic ₦20,000; Standard ₦30,000; Premium ₦45,000; Elite ₦65,000+ |
| Videography/cinematography | Basic ₦40,000; Standard ₦75,000; Premium ₦120,000; Elite ₦200,000+ |
| Content creation | Basic ₦30,000; Standard ₦60,000; Premium ₦100,000; Elite ₦180,000+ |
| Graphic design | Basic flyer ₦5,000; premium flyer ₦10,000; social design bundle ₦25,000; brand identity ₦50,000; complete branding ₦100,000+ |

These are starting prices; final quotes vary by duration, location/travel, event size, equipment, team size, product quantity, styling, complexity and deliverables. The latest birthday prices supersede earlier draft prices (₦20k/₦30k/₦40k/₦55k).

Golden can activate, deactivate, hide and edit services/packages without deleting them. Add-ons include extra edited pictures, outfits/setups, shooting hours, highlight videos, reels, raw media where agreed, extra locations, prints/albums and express delivery. Physical products are optional paid extras. Custom packages/quotes require Golden's approval before sending and retain a snapshot of the accepted price and terms.

## 4. Confirmed booking and scheduling rules

- Client-facing availability is live; only slots that pass server-side availability checks should be shown.
- Golden sets default service durations. The system may estimate duration from service/package/event details, but Golden can adjust the final duration for an individual booking.
- Preparation, teardown and travel buffers are configurable per service.
- The system recommends qualified staff using skills, availability and workload. Golden approves staff assignments.
- The system checks equipment availability and recommends suitable equipment. Golden approves equipment assignments.
- Golden may manually block dates or time slots.
- Multiple bookings per day are permitted only when time intervals, staff, equipment, buffers, service combinations, workload/capacity and manual blocks permit.
- Multi-day events reserve specific agreed time windows on each day, not full days by default. Each day needs date, location, services and expected time window. Golden may block a full day when required.
- Multiple services for one event form one project, one booking reference, one combined quotation and one invoice, while itemised service costs remain visible.
- Clients may edit preferred date/time while pending. GTECH may propose an alternative slot; the client has 24 hours to accept, extendable by Golden.
- Every booking requires Golden/admin approval before official confirmation, even if payment has been received. Golden may approve, reject or adjust the schedule.
- A 15-minute temporary hold reserves the selected slot and required resources, not the entire date. It must be atomic. Partial payment does not extend/reset the hold.
- Fully booked date requests support both a waitlist and a manual review request. A waitlist request does not reserve capacity; Golden approves before confirmation.
- If a client does not respond to confirmation requests, reminders are sent. After 48 hours without response, a pending booking may expire/cancel; Golden may extend the deadline.
- Urgent/same-day bookings are permitted subject to availability and Golden approval; an urgency surcharge of 20–30% may apply and must be disclosed before acceptance.
- Client lateness does not automatically extend coverage. Overtime requires Golden approval and an agreed charge before extra coverage, except exceptional circumstances.

## 5. Confirmed payment and finance policies

- Currency: NGN (₦). Standard deposit: 60%; remaining 40% before final full-quality media delivery.
- Accepted payment methods: bank transfer, debit card and cash.
- Bank transfer proof is evidence only. Golden manually verifies transfer; unmatched payments remain unidentified/pending.
- Multiple partial payments may satisfy the deposit threshold only when the full 60% has been received and verified before the original 15-minute hold expires.
- Golden can approve instalments for the outstanding balance. Full outstanding balance must be settled before final media delivery.
- If balance is not paid by the agreed deadline, allow seven calendar days' grace. After that, the project may be placed on hold; delivery remains suspended. Golden can grant and document extensions with a new deadline.
- Every cash payment must be recorded and generate an official receipt.
- Generate invoice before payment, receipt after payment, and updated invoice after balance/additional-charge changes. Client can download both.
- Invoice includes logo/contact details, invoice number, client/project, itemised service lines, total, 60% deposit, paid amount, outstanding balance, references and applicable tax.
- Processing fees should preferably be absorbed by GTECH and recorded as an operating expense. Any client fee must be disclosed before payment and comply with provider rules.
- Current VAT registration/collection status is unconfirmed; tax configuration must be supported but not activated with invented details.
- Standard 60% deposit is non-refundable after confirmation, subject to Golden's discretion to make exceptions.
- If GTECH cancels, client chooses full refund of payments or rescheduling at no additional booking charge.
- Reschedule requests under 72 hours are at Golden's discretion and may be approved, rejected or charged.
- Duplicate/excess payments require Golden review and approval. Client may choose refund, reusable credit or allocation to another confirmed booking. No silent/automatic credit creation.
- Golden can initiate gateway refunds where supported; externally processed refunds can be manually recorded with proof.
- Promotions support activation/expiry dates, usage limits, per-client targeting, service/package restrictions, full-booking or selected-line discounts, and free extras subject to availability. Stacking is off by default; Golden controls exceptions.
- Custom quotes include expiry, itemised services/extras, terms and Golden approval.

## 6. Client, staff, projects and admin operations

Client dashboard includes booking history/upcoming bookings, invoices, payment records, project progress, completed projects, delivered galleries, reviews and complaints. Clients can update basic account details, download invoices/receipts, and submit cancellation/rescheduling requests for approval.

Inactive accounts are reviewed after 24 months, subject to legal/accounting retention. Client restrictions are permitted with an internal reason and reversible status.

Staff roles are configurable and include Creative Director/Admin, photography, videography/cinematography, editors, graphic designers, content creators, production assistants and project coordinators. Golden manages staff accounts and configurable permissions. Staff see only relevant/assigned information; financial access is restricted. Golden approves leave and availability changes. Staff can update task status (Pending, In Progress, Under Review, Completed, On Hold), report equipment issues, and view assigned deadlines/instructions.

Every confirmed booking generates a project reference. Project stages: Booking Confirmed, Awaiting Event, Shoot in Progress, Editing in Progress, Awaiting Client Review, Final Delivery, Completed, Archived.

Admin dashboard shows bookings by status, revenue, outstanding payments, upcoming events, staff assignments, equipment availability, enquiries and recent activity. Golden manages portfolio by category using approved brand assets. Complaints use Received, Under Review, Awaiting Client, In Progress, Resolved and Closed; Golden is final escalation authority. Clients can request reopening. Reviews are limited to completed/verified bookings; Golden approves, moderates and can respond publicly. Approved reviews display by default subject to moderation.

## 7. Media, privacy and delivery requirements

Standard delivery estimates:
- Birthday photography: 3–5 working days.
- Outdoor photography: 3–5 working days.
- Corporate photography: 5–7 working days.
- Brand/product photography: 5–7 working days.
- Event photography: 5–10 working days.
- Wedding photography: 14–21 working days.
- Videography: 7–14 working days.
- Cinematography: 7–21 working days.
- Graphic design: 2–5 working days.
- Social content: per project schedule.

Golden may set individual project deadlines. Included revisions must be requested within seven calendar days after delivery; additional revisions are chargeable. Preview approval is supported where applicable. Clients may request removal of specific items before final approval.

Private galleries are available for 30 days after delivery; Golden can extend. Restoration depends on original-file availability and may incur a fee. Golden controls gallery permissions, password protection, download access and expiry.

Obtain explicit promotional consent separately for website portfolio, Instagram/TikTok and advertisements. Clients may withdraw consent; stop future use and remove content from channels under GTECH's control within a reasonable period, subject to legal obligations. Private bookings are not used promotionally without separate consent. For minors, parent/legal guardian consent is required before the session.

Private residential address need not be published. Public business address/service-area wording may be added when confirmed. Official phone, WhatsApp, email, domain, registration and tax details remain launch inputs. Business accounts: Instagram @gtech_creatives1; TikTok @Gtechcreatives1. Golden is final management authority.

## 8. Technical and operational readiness checklist

### P0 — must be resolved before affected production workflows
1. Resource-aware scheduling schema and atomic transaction design across event segments, time intervals, staff, equipment, buffers, blocks and holds.
2. Golden approval gate and booking state machine, including 24-hour alternative-slot acceptance and 48-hour no-response expiry/reminders.
3. Payment ledger, idempotent webhooks, transfer matching/manual verification, cash receipts, partial deposits, instalments, duplicate/overpayment approvals, refund/credit audit.
4. Provider selection and validation: NGN settlement, card/bank transfer support, onboarding, webhook verification, refunds, fees and reconciliation.
5. VAT/business registration status and approved invoice identity.
6. Privacy notice, consent/withdrawal, guardian consent, retention schedule and account deletion process reviewed for Nigerian requirements.
7. Contact details, domain, sender email, public service-area wording and approved brand assets.
8. Media file types/sizes/durations, processing, storage/bandwidth budget and archive lifecycle.
9. Backup/restore, monitoring, incident recovery, access controls, RLS, admin audit, concurrency/security tests.

### P1 — finalise during the relevant module
- Exact service duration defaults and duration-estimation rules.
- Staff skills, workload and assignment rules; equipment requirements and assignment policy.
- Financial report definitions: revenue recognition, refund timing, expenses, unpaid bookings and profit formula.
- Email templates, sender domain, retry/failure handling and custom message safeguards.
- Gallery access recovery, share-link revocation and restoration process.
- Supported devices/browsers, accessibility and low-memory/slow-network acceptance criteria.
- Golden approval of final business copy, policies and privacy text.

## 9. Audit conclusion

**Business discovery is complete.** The 85-question management response and subsequent scheduling decisions define the business baseline. Do not issue another broad business questionnaire. Remaining blockers are launch inputs and engineering validation, not missing business discovery. Build Priority 1 end-to-end, plan Priority 2 safely, and keep the creative community in Stage 2.
