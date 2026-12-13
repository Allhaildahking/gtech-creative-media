# GTECH Creative Media — Database Design Plan

**Status:** Logical target design; current Neon implementation is tracked in db/migrations/0001–0007 on the migration branch  
**Updated:** 9 December 2026  
**Database:** Neon PostgreSQL

This is a logical design to review before writing migrations. It deliberately separates business entities and immutable financial records instead of putting the whole application into a few JSON columns.

## 1. Database conventions

- UUID primary keys for application entities.
- `timestamptz` for all absolute timestamps; business scheduling/display uses `Africa/Lagos`.
- `numeric(12,2)` for NGN amounts; never use floating-point for money.
- Lowercase snake_case table/column names.
- Foreign keys and check constraints for integrity; indexes on foreign-key columns and common filters.
- `jsonb` only for genuinely variable provider payloads, optional metadata, or versioned snapshots—not as a substitute for relational tables.
- Soft-archive business catalogue/project records where history must remain; immutable ledger/audit rows are not edited to represent corrections.
- Every mutable business row includes `created_at`, `updated_at`, and where useful `created_by`/actor references.
- All business access is performed through server-side repositories. Ownership predicates, role checks, transactions and exclusion constraints are mandatory. Do not expose the Neon connection string or direct database access to browsers.

## 2. Identity and access

| Table | Purpose |
|---|---|
| `profiles` | User-facing profile linked 1:1 to Neon Auth user |
| `staff_profiles` | Staff employment/contractor profile and availability metadata |
| `roles` | Named roles such as client, booking manager, production manager, finance |
| `permissions` | Atomic permissions |
| `role_permissions` | Role-to-permission mapping |
| `user_role_assignments` | Role assignments, scope, effective dates, actor |
| `staff_skills` | Skills/qualifications linked to staff |
| `staff_availability_rules` | Recurring or date-specific availability |
| `staff_leave_requests` | Leave requests and Golden approval |

Golden's top-level authority must be granted through trusted server-side setup, not user-editable metadata. Staff permissions are least-privilege and configurable.

## 3. Catalogue and pricing

| Table | Purpose |
|---|---|
| `service_categories` | Photography, weddings, corporate, graphic design, etc. |
| `services` | Individual bookable services and active/hidden status |
| `service_packages` | Basic/Standard/Premium/Elite or custom package definitions |
| `package_versions` | Effective-dated price, inclusions, duration estimate, delivery estimate snapshots |
| `service_addons` | Extra images, outfits, hours, reels, prints, express delivery, etc. |
| `package_addons` | Allowed/optional package add-ons |
| `service_resource_requirements` | Skills, equipment types, minimum crew/capacity requirements |
| `pricing_rules` | Location, travel, duration, urgency, event size, team and complexity adjustments |
| `promo_codes` | Discount/free-extra rules, validity, limits, stacking policy |
| `promo_redemptions` | Per-client and global usage tracking |

Keep NGN prices as numeric values and snapshot applied line items into quotes/invoices so future catalogue edits do not mutate existing agreements.

## 4. Booking and scheduling

| Table | Purpose |
|---|---|
| `projects` | Client's overall event/job; project reference and lifecycle |
| `project_services` | One or more requested services under a project |
| `event_segments` | Each day/time/location window for single- or multi-day events |
| `booking_requests` | Client's requested slot, status, response deadlines and approval history |
| `booking_holds` | 15-minute checkout hold, expiry, payment threshold state |
| `resources` | Resource catalogue for equipment and other schedulable assets |
| `equipment_items` | Individual owned/rented equipment, status and maintenance metadata |
| `resource_allocations` | Staff/equipment reserved for an event segment over an effective time interval |
| `manual_blocks` | Golden's date/time/resource unavailability blocks |
| `waitlist_requests` | Fully booked date/time request; does not reserve capacity |
| `booking_events` | Append-only state transition history and actor/reason |

Each `event_segment` stores the actual client-approved coverage interval. Allocations store effective intervals including setup/teardown/travel buffers. The booking hold is a single transactional operation that rechecks availability and inserts all required allocations.

**Concurrency control:** Use PostgreSQL range types and GiST exclusion constraints for overlapping allocations per staff member/equipment item. Use short transactions and, where needed, transaction-scoped advisory locks acquired in a stable resource order. The database constraint is the final protection against race conditions; a prior UI availability check is not enough.

Avoid a polymorphic foreign key for resource identity if referential integrity would be weakened. Prefer explicit staff/equipment foreign keys or a common resource supertype with enforceable subtype relationships.

## 5. Quotes, invoices and payments

| Table | Purpose |
|---|---|
| `quotes` | Custom/standard quotation, expiry, approval and acceptance |
| `quote_lines` | Immutable itemised services, add-ons, discounts and terms snapshot |
| `invoices` | Unique invoice number, project, totals, tax snapshot and payment terms |
| `invoice_lines` | Immutable billed line items |
| `payments` | Payment record and provider/manual reference |
| `payment_events` | Raw verified provider events / reconciliation events with idempotency key |
| `payment_allocations` | Links a payment amount to an invoice or approved credit |
| `refunds` | Refund requests, approvals, provider/external reference and evidence |
| `client_credits` | Explicitly approved reusable credit balance |
| `credit_transactions` | Credit issued, reserved, applied, refunded, or reversed with actor/reason |
| `expenses` | Operating, travel, rental, staff and project expenses |
| `staff_payments` | Payroll/allowance/commission records (Priority 2 UI) |

Use immutable ledger/event rows. Corrections are new reversing/adjustment entries, not silent edits. A verified payment is distinct from a submitted transfer receipt or an unverified provider claim. Idempotency keys and unique provider event IDs prevent double application.

## 6. Projects, tasks and client operations

| Table | Purpose |
|---|---|
| `project_assignments` | Staff assigned to a project and responsibility |
| `tasks` | Project task, assignee, status, deadline and instructions |
| `client_enquiries` | Public enquiry submissions and follow-up state |
| `complaints` | Client issue reports, assigned staff, status and reopen history |
| `reviews` | Review tied to a completed/verified booking |
| `review_responses` | Golden's public response |
| `client_restrictions` | Reversible booking restriction and internal reason |
| `notifications` | In-app/email notification state and delivery reference |
| `notification_preferences` | Optional promotional and staff notification settings |
| `outbound_messages` | Admin message history and targeted-recipient audit |

## 7. Media, privacy and consent

| Table | Purpose |
|---|---|
| `galleries` | Private gallery, expiry, archive and permissions |
| `media_assets` | Object key, type, size, checksum, derivative/original relation and processing state |
| `gallery_access_grants` | Secure guest/client share links, permission, expiry and revocation |
| `gallery_access_events` | Minimal access audit (avoid unnecessary device fingerprinting) |
| `revision_requests` | Per-item/general revision request, included allowance and fee |
| `consent_records` | Consent type/channel, status, timestamp, policy version and withdrawal |
| `guardian_consents` | Guardian attestation and linked minor's project, with minimal data collection |
| `privacy_requests` | Account deletion, access, correction and anonymisation workflow |

Private originals and public portfolio assets should be stored separately. A gallery permission check is always server-side; never expose permanent object keys or unrestricted bucket URLs.

## 8. Administration and audit

| Table | Purpose |
|---|---|
| `business_settings` | Editable contact, invoice, domain, tax and operating configuration |
| `audit_events` | Append-only record of actor, action, target, timestamp, reason and safe metadata |
| `scheduled_jobs` | Durable job metadata/status/retry schedule if not fully delegated to provider queue |
| `webhook_receipts` | Provider, event ID, signature verification result, idempotency and processing state |

Restrict direct update/delete of audit and ledger tables. Privileged operations should be implemented through narrow server-side domain functions and recorded atomically with their business changes.

## 9. Key relationships

```mermaid
erDiagram
  profiles ||--o{ projects : owns
  projects ||--o{ project_services : includes
  projects ||--o{ event_segments : schedules
  projects ||--o{ booking_requests : has
  event_segments ||--o{ resource_allocations : reserves
  booking_requests ||--o| booking_holds : may_create
  projects ||--o{ quotes : quoted
  quotes ||--o{ quote_lines : contains
  projects ||--o{ invoices : billed
  invoices ||--o{ invoice_lines : contains
  invoices ||--o{ payments : receives
  payments ||--o{ payment_allocations : allocated
  projects ||--o{ project_assignments : staffed
  projects ||--o{ tasks : tracks
  projects ||--o{ galleries : delivers
  galleries ||--o{ media_assets : contains
  galleries ||--o{ gallery_access_grants : shares
```

This is conceptual; exact foreign keys and cardinalities will be finalised in migrations.

## 10. Required database invariants

1. A project has one owning client and a unique human-readable project reference.
2. Each invoice has a unique invoice number and immutable line/tax/total snapshot.
3. Amounts are non-negative; payment allocations cannot exceed the verified unallocated payment amount.
4. A booking cannot become confirmed without Golden's authorised approval and verified required deposit.
5. A booking hold has one expiry timestamp; partial payments do not change it.
6. Active allocations cannot overlap for the same staff member or equipment item.
7. A multi-day project contains separate event segments; allocations cover only approved intervals plus buffers.
8. Expired/cancelled/rejected holds release allocations exactly once.
9. Duplicate payment provider events cannot create duplicate payment credits.
10. Final media access is denied while a verified outstanding balance remains.
11. Client/staff data access is constrained by ownership, assignment, role, and explicit permission.
12. Ledger and audit corrections use compensating entries/events rather than destructive edits.

## 11. Authorization design

- Client: read/update their own permitted profile fields; read their own projects, bookings, quotes, invoices, payment history, complaints, reviews, and galleries; create enquiries/booking requests/revision requests subject to validation.
- Staff: read only projects/tasks/segments assigned to them and only the client/media details necessary for that assignment; no finance access unless separately authorised.
- Booking/production managers: manage only the operational records granted by their role.
- Finance: read/manage payment, invoice, refund and expense workflows as specifically granted; no unrestricted media access by default.
- Golden: full business administration through protected role assignment and server-verified permissions.
- Anonymous visitor: read only published catalogue/portfolio/reviews and create rate-limited enquiries; never read client or operational records.

server-side role and ownership checks must use trusted role assignments and ownership/assignment predicates. Do not rely on `TO authenticated` alone. Never use user-editable auth metadata for access control.

## 12. Migration and verification plan

1. Create a local Neon project/configuration and migration workflow before touching production.
2. Create extensions only after verifying availability and necessity (including `btree_gist` for range exclusion constraints).
3. Implement schema in small ordered migrations: identity/roles; catalogue; projects/segments/resources; booking constraints/functions; quotes/invoices/payments; operations; media/consent; notifications/audit.
4. Add server-side role and ownership checks with positive and negative tests for every role.
5. Add concurrent booking tests that race two requests for the same resource interval and prove only one succeeds.
6. Add idempotency tests for repeated webhooks and retries.
7. Run Neon security/performance advisors and review query plans/indexes.
8. Only then create production migrations and apply them after backup/approval.
