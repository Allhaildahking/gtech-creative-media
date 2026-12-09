# Stage 1 deployment and launch runbook

This is the handoff checklist for moving the Stage 1 code from GitHub into a real GTECH environment. The repository and CI are ready for deployment preparation; no production infrastructure or credentials have been provisioned by this work.

## 1. Required accounts and secrets

Create or confirm:
- A Supabase production project.
- A hosting project that supports the Next.js 15 Node runtime.
- A verified Resend sending domain and sender address.
- A GTECH-owned domain and official business email.
- A payment-provider merchant account before enabling card payments.

Set the variables in .env.example using the hosting environment:
- NEXT_PUBLIC_SUPABASE_URL
- NEXT_PUBLIC_SUPABASE_ANON_KEY
- SUPABASE_SERVICE_ROLE_KEY — server-only secret; never expose to browser code.
- NEXT_PUBLIC_SITE_URL — canonical deployed site URL, including HTTPS.
- RESEND_API_KEY
- RESEND_FROM_EMAIL
- GTECH_ADMIN_EMAIL
- CRON_SECRET

Do not add real credentials to Git or commit them to .env.example.

## 2. Supabase setup

1. Create the production project in a region selected for the business and its customers.
2. Enable anonymous sign-in and email/password authentication.
3. Configure the site URL and redirect allowlist for:
   - the production domain;
   - the password-reset route /update-password;
   - the staff invitation/login flow;
   - the local development URL.
4. Link the repository to the project from a trusted environment and apply the checked-in migrations in order.
5. Confirm that all 33 migrations have been applied and that the required extensions, RLS policies, storage buckets, triggers and functions exist.
6. Verify that the portfolio and client-delivery buckets are private. Public portfolio pages use short-lived signed URLs; do not make those buckets public.
7. Create the first director/admin profile through a controlled bootstrap procedure. Never allow users to self-assign management roles.
8. Test client, staff, finance, manager and admin access separately.

The clean local Supabase reset in CI has successfully applied the full migration set. Production application still needs a separate backup and verification step.

## 3. Business configuration before accepting live bookings

Golden or an authorised manager must configure:
- Staff accounts, roles, skills, working hours and leave.
- Real equipment resources and any service-specific equipment requirements.
- Service durations, buffers, package inclusions, add-ons and starting prices.
- The official business contact details and service-area wording.
- The first approved portfolio items and their usage permissions.
- The official invoice identity and any applicable statutory/tax configuration.

The availability preview intentionally routes requests to manual review when required staff or equipment resources are missing. Do not remove that safeguard to make the calendar appear available.

## 4. Email and scheduled work

1. Verify the Resend domain and sender address.
2. Configure the Resend and GTECH admin email variables.
3. Add GitHub Actions repository secrets:
   - GTECH_APP_URL — the deployed HTTPS origin;
   - CRON_SECRET — a long random secret matching the deployed app's environment variable.
4. Enable the GTECH scheduled maintenance workflow. It runs every five minutes and calls /api/internal/dispatch to expire holds, retry notifications and recheck the availability waitlist.
5. Confirm a test notification is delivered and that failed messages remain retryable.

Do not open the internal dispatch endpoint to unauthenticated callers.

## 5. Payments

The current release supports:
- bank-transfer proof submission and manual verification;
- cash payments recorded by authorised staff;
- invoice, payment allocation and receipt records;
- the 60% deposit rule and outstanding-balance delivery lock.

**Debit-card gateway processing is not yet connected.** Before enabling it, choose and onboard the merchant account, implement and test the provider-specific checkout and signed webhook verification, reconcile duplicate/out-of-order callbacks, and verify refund handling. Do not set placeholder payment secrets and assume card payments are live.

## 6. Required business and media inputs

These items are not available in the repository and must come from GTECH:
- Official logo files and approved logo variants.
- Approved portfolio photographs/videos and any graphic-design samples.
- Active portfolio-purpose consent for any client-owned work.
- Official WhatsApp/phone number, business email and domain.
- Public address or service-area wording, if GTECH wants one displayed.
- Business registration and tax/VAT status.
- Approved privacy notice, data-retention schedule and final terms.

The public portfolio is intentionally empty until approved media is uploaded. Client work cannot be published without an active portfolio consent record; withdrawing consent automatically unpublishes linked items.

## 7. Pre-launch acceptance tests

Do not open public bookings until these tests pass in a production-like environment:

- New client registration, guest booking, guest account claim, email confirmation, sign-in and password reset.
- Multi-service booking and multiple event-day windows with different locations.
- Availability preview for available, blocked, on-leave, under-resourced and concurrently-booked windows.
- Quote issue, client acceptance, atomic 15-minute hold, hold expiry and rebooking.
- Partial payments, bank-transfer verification, 60% deposit threshold, cash payment, receipt creation and outstanding balance.
- Golden approval/rejection and alternative scheduling.
- Final delivery blocked before full payment and available after settlement.
- Portfolio upload, private storage, publish/hide/delete, client-consent withdrawal and signed-URL expiry.
- Staff invitation, skill matching, weekly availability, leave approval and leave/booking conflict.
- Waitlist notification after resources become available, with no automatic reservation.
- RLS checks for client, staff, finance, manager and admin roles.
- Mobile browser checks on common Android devices and low-bandwidth connections.

## 8. Known product gaps before public launch

- The booking form now offers server-checked 30-minute start-time suggestions for a selected date. It checks configured staff/equipment, weekly availability, existing allocations, manual blocks and approved leave. Suggestions are advisory; the final 15-minute hold rechecks resources atomically. If no online slot is available, clients can still submit a preferred time for manual review.
- Selected service/package lines currently apply to all event days in a multi-day request. Per-day service assignment is not yet modeled; Golden must review and adjust service coverage per day in the quote and schedule.
- Debit-card checkout is not connected. Bank-transfer proof and cash workflows are implemented.
- CI verifies typecheck, lint, production build and a clean migration reset. Full browser-based end-to-end tests, role-by-role RLS tests and production-like payment/notification tests remain launch gates.
- Production Supabase, hosting, Resend, domain, scheduled worker secrets and payment provider accounts have not been provisioned.

## 9. Current release boundary

Priority 1 is the public business platform and core studio operations. Advanced finance, full equipment maintenance UI, payroll/commissions, promotions/loyalty, advanced analytics and WhatsApp automation remain Priority 2. The creative community remains Stage 2.
