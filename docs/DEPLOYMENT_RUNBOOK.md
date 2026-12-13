# GTECH Creative Media — Neon / R2 / Render preview runbook

**Current state:** isolated migration branch and draft PR. Main is untouched. No production data has been migrated and no production SQL has been executed.

## 1. Required environment

The preview uses:

- Neon PostgreSQL for business records and transactional booking/finance operations.
- Neon Managed Auth for email/password, OTP email verification, password recovery and sessions.
- Cloudflare R2 for private project galleries, original media, portfolio media and payment evidence.
- Render for a separate Next.js 16 Node.js preview service.
- Resend for transactional notifications.
- GitHub Actions for typecheck, lint, build and database migration tests.

No paid plan upgrade is authorised. Render's free service can spin down; do not describe it as always-on.

## 2. Render environment variables

Set these in the Render preview service's secret environment settings. Never commit real values or paste them into chat.

| Variable | Purpose |
|---|---|
| DATABASE_URL | Neon PostgreSQL connection string for the preview branch/database |
| NEON_AUTH_BASE_URL | Neon Auth API base URL |
| NEON_AUTH_COOKIE_SECRET | Random secret of at least 32 characters |
| NEXT_PUBLIC_SITE_URL | Exact HTTPS Render preview origin |
| R2_ACCOUNT_ID | Cloudflare account identifier |
| R2_ACCESS_KEY_ID | R2 scoped access key |
| R2_SECRET_ACCESS_KEY | R2 secret key |
| R2_BUCKET_NAME | gtech-creative-media-private |
| R2_ENDPOINT | https://ACCOUNT_ID.r2.cloudflarestorage.com |
| RESEND_API_KEY | Transactional email API key |
| RESEND_FROM_EMAIL | Verified sender address |
| GTECH_ADMIN_EMAIL | Management notification recipient |
| CRON_SECRET | Long random secret for internal dispatch |
| PAYMENT_PROVIDER_SECRET | Leave unset until a gateway is selected |
| PAYMENT_WEBHOOK_SECRET | Leave unset until a gateway is selected |

Use a Neon preview branch for the Render preview, not the production/default branch. Use a dedicated database role with only the privileges the app needs before production; do not leave the deployed app on a Neon owner credential.

## 3. Neon Auth configuration

The GTECH Neon branch is configured for:

- Email/password sign-in.
- Required email verification using one-time codes (the shared Neon email provider does not support verification links).
- Verification email on sign-up and sign-in.
- Automatic sign-in after successful verification.
- Session revocation after password reset.

Add the exact Render preview origin to Neon Auth trusted origins before testing. Do not use wildcard origins.

The first management account requires controlled provisioning. New sign-ups receive the client application role; never allow users to assign themselves staff, finance, manager or admin privileges. Neon Managed Auth's admin plugin also has its own auth-admin role, separate from the GTECH application profile role.

## 4. Database migrations

The migration runner applies sorted SQL files in db/migrations, records applied versions in app_private.schema_migrations, and uses an advisory lock.

For the preview:

1. Confirm DATABASE_URL points to the Neon preview branch.
2. Run npm run db:migrate.
3. Run the database assertions and two-client/concurrent-allocation tests.
4. Verify the resulting schema and function signatures before deploying.
5. Never run preview migrations against the production/default branch by mistake.

The current CI job tests migrations against an isolated PostgreSQL 17 service. It does not prove that a production data migration has happened.

## 5. Cloudflare R2

The bucket gtech-creative-media-private must remain private. Public access and r2.dev access stay disabled.

The app stores separate objects for full-resolution project originals, watermarked/reduced client previews, portfolio assets and payment evidence.

Signed URLs are short-lived. Original delivery links are issued only after project ownership, admin release and fully-paid invoice checks. Payment evidence is never treated as a verified payment.

Project delivery uploads are performed directly from the browser using short-lived signed PUT URLs. After the Render preview URL exists, configure the bucket's CORS policy with that exact origin only:

- Allowed origin: exact Render preview origin.
- Allowed methods: PUT, GET, HEAD.
- Allowed headers: Content-Type.
- Expose headers: ETag.
- Keep public bucket access disabled.

Portfolio and payment-proof uploads use server-side R2 operations and do not require browser CORS.

## 6. Render preview service

Create a separate free-tier web service from the GitHub repository:

- Branch: migration/neon-r2-foundation.
- Runtime: Node.js.
- Build command: npm install && npm run build.
- Start command: npm start.
- Do not connect the service to main.
- Do not configure production secrets or a production custom domain on this preview.

Only deploy after the current branch's CI is green and the required Neon/R2 variables are set. After deployment, configure the exact preview origin in Neon Auth trusted origins and R2 CORS.

## 7. Email and scheduled dispatch

1. Verify the Resend sender domain and sender address.
2. Configure RESEND_API_KEY, RESEND_FROM_EMAIL and GTECH_ADMIN_EMAIL.
3. Configure a scheduled external invocation of POST /api/internal/dispatch with Authorization: Bearer CRON_SECRET.
4. Confirm expired holds are released, waitlist checks are recorded and failed email jobs remain retryable.

Do not expose the internal dispatch endpoint without the secret.

## 8. Payments

The preview supports bank-transfer evidence submission, manual verification, cash records, invoice allocations and receipts. Card gateway processing is not connected. Do not enable live card payments until a provider is selected, signed webhooks are implemented and replay/underpayment/overpayment/refund tests pass.

## 9. Acceptance gates before merge or production

- [ ] CI green on the latest PR head.
- [ ] Neon Auth sign-up, OTP verification, sign-in, sign-out and password recovery tested with a real mailbox.
- [ ] Two separate client accounts cannot access one another's projects, invoices, receipts, galleries or payment proofs.
- [ ] Staff, finance, manager and admin permissions tested separately.
- [ ] Two concurrent booking requests for the same staff/equipment/time cannot both reserve the resource.
- [ ] Guest booking request is accepted without an account; no slot or payment is created until a verified account is matched and management converts it.
- [ ] Quote acceptance, 15-minute hold, deposit verification and booking approval tested.
- [ ] Original media stays locked until the invoice is fully paid; watermarked previews remain separate.
- [ ] R2 CORS and private signed URLs tested on the deployed preview origin.
- [ ] Render preview deployment and environment configuration verified.
- [ ] Backup, rollback and production data-migration plan reviewed.

Do not merge this draft PR or accept live bookings/payments until the above gates pass.
