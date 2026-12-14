# Stage One implementation audit

**Audited branch:** `migration/neon-r2-foundation`  
**Audit baseline:** `74bb8fe308e01df5b4badef67c50742a6a69fd52`  
**Audit date:** 14 December 2026  
**Release state:** Draft PR #2; not merged. `main` is unchanged.  
**Stack decision:** Keep Next.js 16, React 19, TypeScript, Neon PostgreSQL and the existing Node.js runtime. Rust is not part of Stage One.

## Executive summary

Stage One is a public GTECH website with a guest enquiry and account-free booking-request path, a management workspace, a service/package catalogue, quote and invoice workflow, bank-transfer reference submission, and resource-aware booking holds. The existing wider business schema remains in the repository, but not every legacy capability is part of the current Stage One launch path.

This is a focused implementation audit based on the current branch source, SQL migrations/tests, the CI run for the audited commit, and the available preview deployment metadata. It is not a third-party penetration test, formal security certification, load test, or complete browser end-to-end acceptance.

## Current implementation and stack

- Next.js 16 / React 19 / TypeScript on the Node.js runtime.
- Neon PostgreSQL accessed server-side through the `pg` pool. The pool is capped at five connections per process.
- Ordered database migrations `0001` through `0009` on this branch, including identity/profile bridge, business schema, booking integrity, private gallery foundations, guest requests, account-free guest booking, and the Stage One service catalogue.
- Cloudflare R2 signing/storage helpers and Resend notification dispatch code remain in the codebase; their availability depends on environment configuration.
- No Rust service, crate, build step, or runtime is introduced.

## Security review

### Controls observed in source

- Public enquiry and guest-booking payloads are validated with strict Zod schemas, length/type constraints, and explicit action variants.
- Enquiry submissions use parameterized SQL inside a transaction. The optional marketing preference is stored separately from the enquiry contact permission.
- A honeypot field rejects likely automated form submissions without exposing a success/failure distinction to the bot.
- Guest booking access uses a high-entropy token; the database stores its SHA-256 hash rather than the raw token. The status API applies private/no-store caching and a no-referrer policy.
- Management routes use server-side management/admin context checks before accessing privileged data. Enquiry changes are recorded in the audit log.
- The guest booking hold route verifies the signed-in client owns the project and that the invoice belongs to that project.
- R2 helper functions accept opaque object keys, reject path traversal/control characters, restrict content types and file size, and issue short-lived signed URLs.
- Internal notification dispatch is gated by a CRON bearer secret. Email HTML values are escaped before rendering.

### Risks and gaps

- No application-level rate limiter or CAPTCHA is evident on the public enquiry endpoint. The honeypot is a basic anti-spam measure, not abuse protection. Add shared rate limiting and monitor abuse before broad public promotion.
- The guest access token is carried in a URL query parameter. No-referrer and no-store headers reduce leakage, but access links should still be treated as bearer secrets and excluded from analytics/log capture.
- CI verifies identity bridge/role isolation and selected authorization/schema contracts, but there is no completed role-by-role adversarial test matrix for every management, finance, staff, client, and guest endpoint.
- No independent penetration test, dependency vulnerability review, secret-history review, or production security assessment has been completed as part of this audit.
- R2 and email controls are code-level observations; this audit does not prove production bucket policy, key rotation, sender-domain authentication, or environment-secret correctness.

## Booking and payment rules

- Customers can submit a guest booking request without creating an account. A private status link is returned; the raw token is not stored in the database.
- A guest request does not itself reserve a date, create a payment, or guarantee availability. Management reviews it and converts it into an account-free project.
- A quote is prepared against the project. Quote acceptance creates the invoice/booking request and attempts a resource allocation.
- The initial resource hold is 15 minutes. The database allocator checks configured resource requirements and uses a database exclusion constraint to prevent conflicting active allocations.
- A submitted bank transfer amount and provider reference are recorded for manual verification. The pending transfer extends the hold to 24 hours; submission is not proof that funds have cleared.
- Payment verification and final booking approval are separate management actions. The system must not confirm a booking solely because a customer entered a transfer reference.
- Expired holds are released by the expiry function/next hold lifecycle operation. A new hold must re-check availability rather than rely on an old preview.
- The current seeded catalogue contains six published services and 24 package tiers (Basic, Standard, Premium, Elite). Prices remain custom quotes; no commercial prices were invented.
- Service durations and real staff/equipment capacity are not yet configured. The preview has six services awaiting duration setup, zero active resources and zero required resource rules. The application deliberately cannot promise a bookable date until Golden configures capacity.
- The older multi-day/multi-service schema remains broader than the simplified Stage One guest-request experience. Per-day service assignment and all legacy workflows need separate acceptance before being treated as launch-ready.

## Enquiries: how GTECH receives them

- Website submissions are inserted into `public.enquiries` and an email notification is queued in `public.notification_outbox` in the same database transaction.
- Golden (or the provisioned management account) can review the latest 100 general enquiries at the management route `/admin/enquiries`, under **General enquiries**. The same page also lists guest booking requests.
- The management page requires a valid admin/management session. Golden's confirmed email must be provisioned with the correct role before she can use it.
- An admin email notification is queued only when `GTECH_ADMIN_EMAIL` is configured. The dispatch route sends queued mail only when `CRON_SECRET`, `RESEND_API_KEY`, and `RESEND_FROM_EMAIL` are configured and the protected dispatch job is invoked.
- The customer acknowledgement is also queued for email. Queueing is not the same as delivery.
- No WhatsApp, SMS, or push notification is implemented for new enquiries. Golden should currently check `/admin/enquiries`; email alerts are conditional on the configuration above. Do not promise instant email delivery until the provider and scheduled dispatch are verified.

## Performance and reliability

### Positive implementation choices

- Server-side PostgreSQL access avoids exposing database credentials to the browser.
- The connection pool is bounded (`max: 5`) with finite connection timeout and idle timeout.
- The enquiries management page fetches the latest 100 general enquiries and 100 guest requests rather than loading the full tables.
- Database transactions protect enquiry/outbox insertion and the guest conversion workflow.
- Resource allocation is enforced in PostgreSQL, including conflict protection, rather than relying only on client-side availability hints.
- The CI workflow builds the production Next.js app and exercises migration idempotency, schema constraints, guest holds/expiry, catalogue data, concurrent allocations, and preview smoke endpoints.

### Not yet measured or proven

- No load test, concurrency benchmark, Core Web Vitals report, database query-plan review, or production traffic profile was run for this audit.
- The preview is a free Render web service and may cold-start after inactivity; this is not a latency guarantee.
- The database pool limit is per app process. Confirm total connection budgets if the service is scaled horizontally.
- Public enquiry spam/rate behavior and notification throughput have not been load-tested.
- Full browser interaction from guest submission through quote, payment verification, and admin approval remains unverified.

## Verification status for the audited commit

- GitHub Actions workflow run `49243015997` for commit `74bb8fe308e01df5b4badef67c50742a6a69fd52`: completed successfully.
- `validate`: typecheck, lint, and production build passed.
- `neon-schema`: migration application/idempotency, identity bridge/role isolation, business constraints, guest 15-minute hold/expiry, Stage One catalogue, and concurrent allocation tests passed.
- `preview-smoke`: public preview pages/catalogue and unauthenticated internal-dispatch rejection passed.
- The commit fixes the contact form reset bug by retaining the form element before awaiting the request. The enquiry itself was separately verified in the preview database.
- Render preview deployment for this commit was manually triggered because the service has auto-deploy disabled. At the time this audit was written, the new deployment was still building; the previous live deployment was commit `5e9bf940dc3f0c2e23760f08db161250a16db3b1`. Re-check Render's deploy status before claiming the audited commit is live.

## Unfinished launch requirements

1. Golden must provide actual duration for each service, staff/equipment inventory, and service-specific resource requirements.
2. Provision Golden's confirmed email as an admin identity. Do not guess the email or grant admin access to an unverified identity.
3. Configure and verify `GTECH_ADMIN_EMAIL`, `CRON_SECRET`, Resend API key/from address, and a reliable scheduled invocation of the internal dispatch endpoint if email alerts are wanted.
4. Add shared rate limiting and abuse monitoring to public enquiry and guest-request endpoints.
5. Complete a browser-based end-to-end test: enquiry, guest request, management review/conversion, quote acceptance, 15-minute hold, transfer-reference submission, manual payment verification, and separate booking approval.
6. Complete role-by-role authorization tests, private media upload/download tests, notification retry/deduplication tests, mobile/accessibility checks, and a basic performance/load test.
7. Golden must provide the official WhatsApp contact number and approved portfolio images. The gallery remains empty until approved assets are supplied and configured.
8. Online card/payment gateway integration, customer accounts, and any additional messaging channels remain deferred. Bank-transfer reference entry is a manual-verification workflow, not an online payment gateway.
9. Confirm privacy notice, data retention, and consent wording before public launch.

## Release decision

**Not approved for public booking launch yet.** The current branch has useful automated coverage and the public enquiry/guest-request foundations, but real booking capacity, admin provisioning, dependable notification delivery, abuse controls, and full browser acceptance remain outstanding.

**Do not merge this PR.** Keep the branch and preview isolated until the launch requirements are completed and explicitly accepted.
