# Stage 1 implementation audit

**Branch:** `migration/neon-r2-foundation` (draft PR #2)  
**Audit date:** 9 December 2026  
**Scope:** Static review of the current branch contents and key booking, payment, authorization, notification, and delivery paths.

## Current implementation inventory

The branch contains a Next.js 16 / React 19 / TypeScript application, Neon Managed Auth, public service and booking pages with server-checked 30-minute slot suggestions, client account/project screens, management and staff screens, API routes for core operations, and 34 ordered SQL migration files (`202612090001` through `202612090034`).

The migrations cover the initial domain schema, quotes/invoices/payment ledger, role/ownership checks and resource availability, hardened booking RPCs, automatic staff/equipment allocation, guest enquiry support, catalogue seed data, management/finance guards, private storage, atomic finance operations, booking management, notifications, client requests/complaints, event duration confirmation, payment receipts, consent/guardian controls, basic expenses, finance-role scoping, baseline equipment requirements legacy booking-RPC removal managed portfolio library client-consent withdrawal safeguards and private portfolio media.

The application uses verified Neon Auth identities for client/staff/management sessions. Guests can submit structured booking requests without accounts; no project, slot hold or payment is created until management matches the request to a verified account. Quote acceptance reuses the pending booking request when creating the 15-minute resource hold.

## Static review observations

- The booking form can request 30-minute start-time suggestions for a selected date. The server-side PostgreSQL function checks configured staff/equipment requirements, weekly availability, existing allocations, manual blocks and approved leave. The booking request flow accepts multiple service/package lines and multiple non-overlapping event-day windows, each with its own location and time range. Suggestions are advisory and the final hold rechecks resources atomically; no slot is held until a quote is accepted.
- Guest clients can secure persistent account access from the client dashboard by adding a password and confirming the booking email. Registered clients can request a password-reset email and set a new password through the recovery flow.
- The portfolio library stores approved image/video records in a private media bucket, supports admin uploads with descriptive alt text, requires an active portfolio-purpose consent for client media, and serves only published records on the public gallery through short-lived signed URLs from a private bucket. A database trigger unpublishes client media when its consent is withdrawn; no permanent public object URL is exposed. The public gallery will remain empty until GTECH supplies approved assets.
- Approved staff leave is materialized as a blocking resource allocation, so both availability preview and final hold creation exclude staff during approved leave. Conflicting leave approvals fail rather than silently overbook.
- Requests that fail the availability preview are added to a waitlist and manual review. The scheduled worker rechecks pending entries, notifies the client and GTECH when resources open, and never reserves capacity automatically. Booking approval/rejection closes the waitlist entry.
- The booking hold route authenticates the session, verifies project ownership and invoice/project association, and delegates resource allocation to a server-side PostgreSQL function.
- The automatic hold RPC validates invoice association, requires confirmed event durations and service resource requirements, allocates staff/equipment inside a transaction, and relies on a GiST exclusion constraint to prevent overlapping active allocations.
- The approval RPC checks the expected deposit state, active hold, active allocations, and successful payment allocations against the specific invoice before confirming.
- Profile self-service updates are restricted to name and phone; role changes are not exposed through the profile update surface.
- Finance users are separated from broad management reads: a migration restricts general management role/ownership checks to managers/admins and grants finance read access only to financial records and payment proof objects. The finance dashboard routes finance users directly to the finance desk.
- Every published launch service now requires at least one equipment resource as well as its configured staff requirement; service-specific equipment skills and quantities remain configurable by management.
- The branch now matches the main-branch shared finance migration and removes the superseded legacy hold RPC in a later migration; active holds use the invoice-bound automatic resource allocator.
- Management API routes check the signed-in profile role before using the server-only PostgreSQL pool.
- Payment proof upload checks invoice visibility through the authenticated client, restricts file types/size, stores the file in private storage, and creates a pending payment record rather than crediting it automatically.
- Delivery download checks authenticated ownership, delivery availability/expiry, and outstanding invoice status before issuing a short-lived signed URL.
- The notification worker uses a database claim function with `FOR UPDATE SKIP LOCKED`, retry scheduling, and a CRON secret gate.

These are static code observations, not proof of runtime correctness or a completed penetration test.

## Verification status

An earlier migration-branch CI run passed TypeScript, ESLint, production build, profile bridge, Neon schema assertions, migration-runner idempotency, two client identities and concurrent allocation collision tests. Later application/UI changes still require a fresh green run on the latest PR head. The workflow also stopped the local Neon stack successfully.

These automated checks do not replace end-to-end, authorization or production-environment testing.

## Known product gaps before public launch

- The booking form now offers server-checked 30-minute start-time suggestions for a selected date. It checks configured staff/equipment, weekly availability, existing allocations, manual blocks and approved leave. Suggestions are advisory; the final 15-minute hold rechecks atomically. A preferred time can still be submitted for manual review if no suggested slot is available.
- Selected service/package lines currently apply to all event days in a multi-day request. Per-day service assignment is not yet modeled; Golden must review and adjust service coverage per day until that is implemented.
- Debit-card checkout is not connected. Bank-transfer proof and cash workflows are implemented.
- Full browser-based end-to-end tests, role-by-role role/ownership checks tests and production-like payment/notification tests remain launch gates.

## Verification still required

1. End-to-end guest booking, quote acceptance, 15-minute expiry, deposit verification, Golden approval, and competing-resource concurrency tests.
2. role/ownership checks tests using anonymous-auth, ordinary client, staff, finance, manager, and admin identities.
3. Payment-proof ownership, duplicate submission, invoice overpayment, payment allocation and receipt consistency tests.
4. Private delivery upload/download and unpaid-balance denial tests.
5. Notification worker retry, duplicate delivery, waitlist recheck, and scheduled invocation tests.
6. Mobile layout, accessibility, and browser smoke tests.

## Launch configuration still needed

The Neon project and private R2 bucket exist, but no production data has been migrated and no Render preview has been deployed. Payment gateway and final email/domain configuration remain outstanding. Do not accept real bookings or payments until those are configured and the checks above pass.

GTECH must still supply/approve official logo and portfolio assets, contact details, domain, business registration/tax details, privacy notice and retention schedule. Tax collection must remain disabled until VAT status and applicable treatment are confirmed.

## Release gate

Stage 1 code is merged to main, but this is not launch approval. Do not enable public bookings until the known product gaps are resolved or formally accepted, critical workflow and authorization tests pass, and a production-like deployment has been verified.
