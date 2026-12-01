# Engine integration plan (1 Dec 2026)

**Purpose.** Turn the 50 capability engines from scored estimates into fully functional, tested and integrated engines, in launch-risk order. Scores come from `FINAL_ENGINE_SCORES.md`; this file says what is still needed per engine. Effort is in *sessions* (one focused working session each, estimate only).

Tiers: **P0** launch-critical (15 engines), **P1** pilot hardening (25), **P2** scale (10).

**Definition of done for an engine** (all must hold): contract in `platform/engines` with tests; adopted in every product that needs it through `@kiorex/engines` or a documented product adapter; additive migration only; flag or permission gated and OFF until reviewed; unit plus end-to-end tests in each adopting product; verified on kx-test with a signed-in user; documented in the product README and `_docs/phase0`; score re-issued with evidence. An engine blocked on a vendor, counsel or regulator is **not done** until that item is closed.

| Tier | ID | Engine | Score | Evidence | Next integration step | Needs besides code |
|---|---|---|---|---|---|---|
| P0 | E01 | Identity/Authentication | 72 | ESTIMATE | Pharmacy/Lab/Clinic auth modules to one contract; enable Passport MFA | Founder switch for MFA; cross-product login e2e |
| P0 | E02 | Authorization | 68 | TESTED this programme | Adopt policy engine as the single decision point in Pharmacy first (default-deny audit), then Lab; keep Clinic roles and add a parity test | Clinic role model is live: migrate by parity tests only |
| P0 | E03 | Multi-Tenancy | 72 | TESTED this programme | Cross-product tenant-isolation suite (two tenants, every route class) in Pharmacy and Lab; quotas and offboarding job | None |
| P0 | E16 | Prescription Engine | 80 | ESTIMATE | eRx: keep OFF until key custody and written legal confirmation | Counsel and regulator; never market as integrated |
| P0 | E19 | Consent and Data Sharing | 76 | TESTED this programme | Adopt consent engine for new sharing paths; parity tests against existing Clinic consent | Counsel on consent law |
| P0 | E22 | Clinical Safety | 76 | TESTED this programme | Rule approval and versioning for Pharmacy interaction/allergy rules (maker-checker) | Clinical approvers named |
| P0 | E30 | Kiorly Pay | 74 | TESTED this programme | Real provider adapters one product at a time, sandbox first; never simulate success | Vendor contracts (FD-04) |
| P0 | E31 | Financial Ledger | 74 | TESTED this programme | Single ledger invariants suite run against all three ledgers | None |
| P0 | E32 | Reconciliation and Settlement | 74 | TESTED this programme | Lab reconciliation done; add Pharmacy and platform settlement; bank feed | Counsel gate on funds flow |
| P0 | E35 | Commission and Revenue Sharing | 66 | ESTIMATE | Stay blocked until counsel and FD-10 | Counsel and founder |
| P0 | E38 | Notification | 70 | TESTED this programme | Real SMS, email, WhatsApp providers with opt-out and delivery tracking | Vendor contracts (FD-04) |
| P0 | E46 | Event and Messaging | 74 | TESTED this programme | Inbox and dead-letter in Clinic, Lab, Radiology and the eRx lifecycle where retry matters; controlled replay screen | None |
| P0 | E47 | Document and Media | 66 | TESTED this programme | Malware scanning for uploads (scanner service), verified | Scanner infrastructure |
| P0 | E48 | Audit and Compliance | 72 | ESTIMATE | One audit contract; tamper-evident chain verification job in each product | None |
| P0 | E50 | Observability | 68 | TESTED this programme | SLO endpoints in every product, one alerting rule set, OpenTelemetry on the real stack | Observability stack decision |
| P1 | E04 | Organization Management | 66 | ESTIMATE | Department and group as first-class (additive tables) | Product decision on hierarchy |
| P1 | E05 | Module and Vertical Registry | 82 | TESTED this programme | Keep registry and fitness gates in CI of every repo | None |
| P1 | E06 | Entitlement and Feature Flag | 74 | ESTIMATE | One flag gate package replaces three copies (G-03) | Shared package release |
| P1 | E07 | Configuration | 70 | TESTED this programme | Config resolver behind org/branch/user settings in Pharmacy and Lab | Settings migration plan |
| P1 | E08 | Localization | 70 | ESTIMATE | Country tax and terminology packs beyond Egypt | Counsel and market input |
| P1 | E09 | Provider Onboarding | 80 | ESTIMATE | Keep; add expiry reminders for licences | None |
| P1 | E10 | Patient Identity | 76 | ESTIMATE | Adopt patient-identity engine in Lab, Pharmacy, Radiology (merge/unmerge review first) | Clinical review of merge rules |
| P1 | E11 | Patient Management | 68 | ESTIMATE | Shared matching contract only; no merge of registries | None |
| P1 | E12 | Clinical Records | 74 | ESTIMATE | FHIR export from Clinic (read-only first) | Terminology mapping (E20) |
| P1 | E13 | Scheduling | 76 | ESTIMATE | Shared room/equipment resource across verticals | Radiology/Dental scheduling design |
| P1 | E15 | Clinical Order Engine | 64 | ESTIMATE | Generic order reference across Clinic, Lab, Pharmacy, Radiology | Cross-product contract version |
| P1 | E17 | Diagnostic Results | 82 | ESTIMATE | Radiology reporting to release parity with Lab | Radiology live PACS |
| P1 | E18 | Referral | 70 | ESTIMATE | Cross-tenant ReferralIssued consumer contract (FD-08) | Consumer contract decision |
| P1 | E20 | Clinical Terminology | 68 | TESTED this programme | Terminology service with licence gate; ICD/SNOMED only if licensed | Licences |
| P1 | E21 | Care Pathway | 51 | TESTED this programme | Pathway engine for post-op and chronic care in Clinic (flag OFF) | Clinical content owners |
| P1 | E24 | Pricing | 72 | ESTIMATE | Price-list approval parity in Clinic | None |
| P1 | E25 | Commerce Order | 78 | ESTIMATE | Keep; add idempotency e2e under load | Real-env load |
| P1 | E27 | Procurement | 69 | TESTED this programme | Done in Pharmacy (tiers, match); add Lab central-procurement tiers | Kiorex deploy of Pharmacy |
| P1 | E29 | Billing and Invoicing | 72 | ESTIMATE | Export-only invoicing; Egypt e-invoice stays not asserted | Counsel and tax authority |
| P1 | E34 | Insurance and Claims | 41 | TESTED this programme | Insurer connectivity via a signed integration; claims engine behind the port | Insurer contract |
| P1 | E36 | Marketplace | 82 | ESTIMATE | Keep; marketplace load test | Real-env load |
| P1 | E37 | Search | 68 | TESTED this programme | Search P95 under 500 ms measured on a real stack | Real-env load |
| P1 | E40 | CRM and Engagement | 60 | TESTED this programme | Consent-aware campaigns in platform growth module | Provider contracts |
| P1 | E42 | AI Orchestration | 56 | TESTED this programme | Agent registry and evaluation harness in platform; clinical AI stays disabled | Approved models; clinical sign-off |
| P1 | E45 | Integration and Interoperability | 72 | ESTIMATE | Live PACS/DICOM and FHIR conformance on a real stack | Vendor PACS |
| P2 | E14 | Queue Management | 72 | ESTIMATE | Queue in Radiology and Dental | None |
| P2 | E23 | Catalog | 72 | ESTIMATE | Catalogue sync contract | None |
| P2 | E26 | Inventory | 70 | ESTIMATE | Consolidate Pharmacy and Lab inventory only if a third consumer appears | Design decision |
| P2 | E28 | Fulfillment | 70 | ESTIMATE | Delivery SLAs | None |
| P2 | E33 | Subscription | 80 | ESTIMATE | Consolidate subscription adapters | Shared package release |
| P2 | E39 | Communication | 60 | ESTIMATE | Unified conversation store | Product decision |
| P2 | E41 | Ratings and Reputation | 74 | ESTIMATE | Keep | None |
| P2 | E43 | Knowledge and RAG | 30 | TESTED this programme | Embeddings and a vector index behind the access filter | Embedding provider and DPA |
| P2 | E44 | Workflow and Business Rules | 70 | ESTIMATE | Keep deterministic state machines per domain | None |
| P2 | E49 | Reporting and Analytics | 72 | ESTIMATE | Cross-product reporting | Data warehouse decision |

## Order of work

1. **P0 engineering (no outside dependency):** E03 isolation suite, E31 ledger invariants, E46 inbox and replay in real flows, E48 audit verification job, E50 SLO and alerting in every product, E47 scanner (needs infrastructure), E22 rule approval, E02 and E19 adoption with parity tests.
2. **P0 with an outside dependency (start the outside work now):** E30 and E38 vendor contracts, E16, E32 and E35 counsel items, E01 MFA switch.
3. **P1** in the order the pilot needs them; **P2** only when a second consumer or the load demands it.
4. After each engine: deploy to kx-test, verify signed in, re-issue the score.

## Honest scope

Roughly 60 sessions of engineering (estimate) plus the outside items. The outside items (vendors, counsel, regulators, infrastructure) set the launch date, not the code. Nothing in this plan changes the verdict until Gate F (real-environment restore, load, failover) and Gate G (counsel, regulator, clinical) are closed.

## Pharmacy adoption evidence (1 Dec 2026, pharmacy `main`, local only)

Seven P0 engines were worked in Kiorly Pharmacy, one commit each, with the Pharmacy unit suite at 399 and the full e2e suite at 378, `tsc` clean, on a throwaway Postgres. **Against the definition of done, none is complete**: nothing is deployed to kx-test or verified signed in, and the other products and scores are untouched. Status per engine:

| ID | Pharmacy status | Evidence | Still open for done |
|---|---|---|---|
| E03 | Suite done, **partial** (Pharmacy only) | `tenant-isolation-sweep.e2e.test.ts`: every OpenAPI route called by a second tenant, ids and markers of the first never appear, no row changes, machine API included; two 500s found and fixed | Lab and Clinic suites; quotas and offboarding job; kx-test run |
| E31 | Suite done, **partial** (Pharmacy only) | `ledger-invariants.e2e.test.ts`, 11 tests incl. fast-check; concurrent void and return race found and fixed | Lab and Clinic ledgers; kx-test run |
| E22 | Built, flag-equivalent OFF, **partial** | per-org policy, `ClinicalRuleVersion`, `safety.rule.approve`; 3 e2e + 6 unit (engine parity) | Scope is tenant rules only (built-in and global are product-governed); an existing tenant's rules stop firing when the policy is switched on until versions are approved, so switch on only with named approvers; no UI; clinical sign-off |
| E46 | Built for Kiorex order intake, **partial** | `inbound-inbox.e2e.test.ts` (3), existing inbox tests (4, need `INBOX_TEST_DATABASE_URL`); `/ops/inbox`, replay with `inbox.replay` and audit | Clinic, Lab, Radiology; eRx lifecycle left as is (unique indexes already dedupe); no replay screen; no background retry worker (retry is the sender's re-delivery) |
| E48 | Built, **partial** | `AuditChainCheckpoint`, seal and verify, 5 unit + 5 e2e incl. tamper cases | Scheduled seal; verifier in Clinic, Lab, Radiology; a transaction older than the margin could still false-alarm |
| E50 | Built, **partial** | `GET /ops/slo`, stats middleware, 2 e2e + unit | Alert delivery, one rule set, OpenTelemetry (stack decision); other products |
| E02 | Parity tests done, **partial** | `policy-parity.node.test.ts` (7), `route-policy-coverage.e2e.test.ts`; 41 signed-in-only routes pinned | The policy engine is not the decision point (live RBAC kept); Lab parity; service-level checks of the 41 not re-audited |

New permissions in the platform registry snapshot: `pharmacy.safety.rule.approve`, `pharmacy.inbox.replay`, `pharmacy.audit.verify`. New launch-locked flag: `pharmacy.inbound_inbox`. Contract changes needed in `platform/engines`: none found.

## Pharmacy P1/P2 batch and kx-test deploy (1 Dec 2026)

Commits on Pharmacy `main` up to `47d2696`; unit 399, e2e 389, `tsc` clean. Deployed to kx-test as `pharmacy-api:47d2696` (pre-deploy dump `/srv/kx/backups/pharmacy-pre-p1ph-20261201T104945Z.dump`; other products' tags unchanged; container healthy, all migrations through `config_entries` applied, `/health/ready` 200, new routes answer 401 without a token). **Not verified signed in**: no kx-test staff credentials were available to this session, so no engine is "done" by the definition.

| ID | Pharmacy status | Evidence | Open |
|---|---|---|---|
| E24 Pricing | **Built, partial** | price-approval policy (OFF), `PriceChangeRequest`, `price.approve`; 3 e2e | Clinic parity; signed-in check |
| E25 Commerce order | **Tests done, partial** | `idempotency-load.e2e.test.ts` (3) | Real-environment load |
| E07 Configuration | **Built, partial** | `ConfigEntry`, `/config/*`, 3 e2e; nothing consumes the 4 keys yet | Move real settings behind it; Lab |
| E19 Consent | **Parity test only, partial** | `consent-parity.e2e.test.ts` (2) | New sharing paths (none exist); counsel on consent law |
| E10, E11 | Already on `@kiorex/patient-identity` (vendored, earlier work); not re-verified here | | Merge-rule clinical review |
| E06, E23, E26, E28, E33, E44, E49 | **Not started** | There is no contract in `platform/engines` or `@kiorex/engines` for these; inventing product-local ones would add to the G-01..G-08 duplicates | Contract design in the engines session first (E06 and E33 are the shared-package consolidations G-03 and the subscription adapter) |
| E47 | **BLOCKED** | Needs scanner infrastructure | Scanner service |
| E16, E30, E32, E35, E38, E34, E36, E37, E45, E43, E42, E40, E29, E08, E09 | **BLOCKED** (vendor, counsel, regulator or real-environment items) | | See the table above |

New permission: `pharmacy.price.approve` (snapshot updated with that line only). Contract changes needed in `platform/engines`: none for the built items; the "not started" engines need contracts first.


## Clinic adoption evidence (1 Dec 2026, Clinic `main` e42a5bc7 and `kiorex` 91ef21de, pushed with `[skip ci]`, NOT deployed)

Seven P0 engines worked in the Clinic, one commit each, all additive and OFF by default. Run on a private throwaway Postgres 16 (`test_p0`, demo seed): API unit 1823 (1821 pass, 0 fail), API integration 1106 pass 0 fail (includes the new suites), `tsc` clean, money-coverage gate ran, `docker build` of `apps/api/Dockerfile` succeeds (needed `NODE_OPTIONS=--max-old-space-size=5000` for the compile step locally, not added to the repo) and the image boots to `/health/ready` OK as uid 1000 with the vendored `@kiorex/engines`. **Against the definition of done none is complete**: nothing is on kx-test or verified signed in, scores untouched. The pre-push CI mirror was skipped (`SKIP_CI_TEST=1`: it uses the shared local Postgres); its steps were run by hand against the private database, web unit and the Playwright golden path were not run (no web change).

| ID | Clinic status | Evidence | Still open for done |
|---|---|---|---|
| E03 | Suite done, **partial** | `e03-tenant-isolation.integration.test.ts`: real compiled app, Nile Care vs Delta Family, 927 documented operations: 395 reads and 282 writes with the other org's ids (201 answered 2xx, each triaged against the other org's own view and a non-existent id), own-id reads, anonymous, integration token, B-row fingerprint unchanged. **No leak found.** Positive control proves the detector sees B's data | Quotas and offboarding job; marketplace HMAC platform routes only covered by existing kx suites; kx-test run. The OpenAPI document was stale (25 routes) and was regenerated |
| E31 | Suite done, **partial** | `e31-ledger-invariants.integration.test.ts`: 7 data + 6 behaviour invariants pass. **Gap E31-G1**: a SERVICE split payment has no idempotency key, a retry posts twice (todo test; not fixed, money path) | Lab ledger; kx-test; E31-G1 fix needs an additive request key |
| E46 | Built, flag OFF, **partial** | Additive migration `20270318090000_inbound_event_dead_letter`; `INBOUND_DLQ_ENABLED`; FAILED/DEAD with envelope, org-scoped admin replay, audit; 6 integration + 4 unit tests; 53 existing lab tests unchanged | Only inbound lab events; no replay screen; no background retry; kx-test |
| E48 | Built, **partial** | Read-only hash chain over (createdAt,id), day digests, baseline compare, endpoint (`AUDIT_INTEGRITY_ENABLED`) and `npm run audit:verify`; edit, delete and back-dated insert each detected in tests. The Clinic log had no tamper evidence before | Proves integrity only against a baseline kept outside the DB (no baseline = fingerprint only); scheduled run and baseline storage need a decision; write-time chain would need a write-path change. Pharmacy uses a stored checkpoint design; not yet unified |
| E19 | Parity tests done, **partial** | `e19-consent-parity.integration.test.ts` (74): scopes incl. RADIOLOGY_REFERRALS, PRESCRIPTIONS (the eRx/Rx hand-off gate), AI/data/marketplace/marketing vs engine ledger; contract vendored with pinned SHA. Divergences pinned: hasActiveConsent ignores tenant, no expiry, re-grant reuses row, legacy data-consent row | Live code not replaced; counsel on consent law. eRx is not described as integrated or legally valid |
| E02 | Parity tests done, **partial** | `e02-authorization-parity.integration.test.ts` (169): 11 capabilities x 13 roles, new-role guard, refund maker-checker on Postgres. employee.manage/archive, invoice.generate, operation.admin_edit use the primary role only | Live RBAC kept; not the single decision point |
| E50 | Built, flag OFF, **partial** | `GET /platform/observability/slo` (+`/metrics`), stats middleware, per-class burn-rate via shared `@kiorex/engines` 0.1.1 (vendored tarball and lockfile), `SLO_STATS_ENABLED`; 9 unit tests; live server smoke with the flag on | Alert delivery (logged as `SloBurn` only); process-local, cleared on restart; targets unvalidated by load; OpenTelemetry; kx-test |

New env flags (Clinic, all unset = identical behaviour): `INBOUND_DLQ_ENABLED`, `AUDIT_INTEGRITY_ENABLED`, `SLO_STATS_ENABLED`. Details: Clinic `Docs/PHASE0_ENGINES.md`. Contract changes needed in `platform/engines`: none.

## Clinic adoption evidence, session "quizzical-pike" (1 Dec 2026, local only, nothing pushed or deployed)

Clinic branch `claude/quizzical-pike-0049cf` (based on `main` 233e720a, prepared for `main`, **not pushed**) and the same six commits cherry-picked onto local `kiorex` (**not pushed**). All commits carry `[skip ci]`. Companion work by session p0-clinic (E03, E31, E46, E48, E19, E02, E50) is separate and not repeated here. Verified on a throwaway Postgres 17 (port 55491, removed afterwards), never :5433 and never a live DB. `npx tsc --noEmit` clean; full Clinic unit suite 1826 pass, 0 fail (after the fitness-gate fix); the new Postgres suites 31 pass.

| ID | Status | What exists | Evidence | Still open for done |
|---|---|---|---|---|
| E21 | **Built, partial** | Tables `CarePathway`, `CarePathwayInstance` (additive), service and `/care-pathways/*` routes, engine contract copied byte for byte (`pathway.engine.ts`, SHA pinned and compared with the platform file) | 9 tests (5 unit, 4 Postgres): guards, version pinning, tenant isolation, flag OFF = 404 and no rows | `CARE_PATHWAY_ENABLED` OFF; no UI; no clinical pathway content (content owners); not on kx-test; a copy of the contract, not the shared package |
| E12 | **Built, partial** | Read-only `GET /fhir/r4/patients/:id/bundle` (Patient, AllergyIntolerance, Encounter, Condition, MedicationRequest), `FHIR_EXPORT_ENABLED` OFF | 7 unit + 4 Postgres: finalized encounters only, no national id, role gate, registry scope, 404 across tenants, audited | Not run through the official HL7 validator; no SNOMED/RxNorm (E20 licences); no search, no write; not on kx-test |
| E24 | **Parity done, partial** | `e24-price-approval-parity.integration.test.ts`, live code untouched | 6 Postgres tests. No E24 contract exists in `platform/engines`, so the reference is the Clinic's own maker-checker rule. **Divergences pinned:** the Clinic web platform path and clinic service prices publish with no approval record | Decision whether to extend maker-checker to those two paths |
| E44 | **Suite done, partial** | `e44-state-machines.node.test.ts` over subscription and operation machines (every pair, full subscription matrix pinned) | 12 tests | Other Clinic status flows (appointment, clinical order, invoice) are not machine-checked |
| E49 | **Integrity suite done, partial** | `e49-reporting-integrity.integration.test.ts` | 5 Postgres tests. **Finding G1 (real, not fixed):** a branch manager or clinic admin with no clinic assignment sees the whole organisation's revenue in P&L (empty scope is treated as unrestricted; the patient registry returns nothing for an empty scope) | Founder decision on G1; cross-product reporting needs the warehouse decision |

Not touched by this session: E02, E03, E19, E31, E46, E48, E50 (p0-clinic). Scores not re-issued. Nothing deployed; the `main` push deploys to the live Clinic and needs the founder's go.

## Shared runtime engines and architecture fitness (1 Dec 2026, ADR-100)

Founder decision: each vertical is a strict, loosely coupled modular monolith and **no engine code is repeated** across verticals or modules. `@kiorex/engines` 0.2.0 now holds the reusable runtime code the Pharmacy P0 work had copied locally, each as pure logic plus a small port the product implements.

| Extracted from Pharmacy | Engine and import | Port the product implements | Pharmacy now |
|---|---|---|---|
| `audit/audit-chain.ts` and the seal/verify loops (E48) | `auditChain` (`sealAudit`, `verifyAudit`, `chainStep`, `GENESIS`) | `AuditStore` | copy deleted; 60-line Prisma store |
| `outbox/inbox.service.ts` run/deliver/replayAndApply (E46) | `inboxRunner.InboxRunner` | `InboxStore<Tx>` | copy deleted; Prisma store, same public methods |
| `modules/observability/api-stats.ts`, `slo.ts` (E50, copied from Lab) | `requestStats` (`ApiStats`, `availabilityReport`) | none | copies deleted; controller is one line |
| `clinical/safety-rule-approval.ts`, price approval self-check (E22, E24) | `makerChecker.decideMakerChecker` | none | both call the engine |
| policy parity loop (E02) | `policy.policiesFromRoles`, `policy.parityMismatches` | none | parity test calls it |
| tenant-isolation sweep, route-policy audit, ledger invariants (E03, E02, E31) | `@kiorex/engines/testkit`: `tenantSweep`, `routePolicy`, `ledger` | fixtures and a bound `Caller` per actor | the three suites keep only fixtures |

**Fitness rules** (`platform/testkit/arch-fitness.ts`, run in `platform` for every product and in each product repo): E1 engines import only engines and `node:crypto`; P1 products import engines only through the index; M1 modules talk through public surfaces only; D1 no function repeats an engine function (token hash and identifier-erased structure hash). Existing violations are named in `platform/test/arch-baseline.json` and `apps/api/arch-baseline.json` (ratchet: new ones fail, fixed ones must leave the list).

**Still duplicated, and why**
- **G-02 plumbing** (flag snapshot client 3 copies, outbox 4, audit write path 3, subscription kernel adapter 2): not extracted here. Each is tied to a product's own tables and live flows and needs its own port design and parity tests; the audit write path is the next candidate (adopt `auditChain` for Clinic, Lab, Radiology verification first). D1 will flag any copy once its engine exists.
- **Lab `api-stats.ts`** (5 functions, listed in the baseline) and Lab `slo.ts`: Lab adopts `requestStats`; session eng-lab was told.
- **Clinic, Lab, Radiology** have no audit verifier or inbox runner yet: they adopt, not copy.
- **M1 deep imports:** Pharmacy 22, Lab 16, Clinic 436 (flat layout; services import controllers and helpers of other modules). Listed, not fixed: each fix touches live code and needs its own tests.
- **G-01** (payment provider) was closed earlier by `@kiorex/pay-contract`; **G-03 to G-08** are flag, permission and manifest gaps, not repeated code, and are unchanged by this work.

## Lab adoption evidence (1 Dec 2026, kiorly-lab `main`, pushed, NOT deployed)

Seven P0 engines worked in Kiorly Lab, one commit each (`f272b50` E03, `923db8f` E31, `6238313` E46, `ccbe128` E48, `260a32c` E50, `46d2da6` E22, `7c5934b` E19; hashes as pushed), tests with each, all migrations additive, every new behaviour OFF or harmless by default. Run on a private throwaway Postgres 17 on port 55477 (`DATABASE_URL` and `TEST_DATABASE_URL` both exported), never :5433 and never a live database: API unit **452 pass 0 fail**, API e2e **442 pass 0 fail**, `tsc --noEmit` clean, `Docs/openapi.json` regenerated (548 paths), platform registry snapshot updated for every new permission. **Against the definition of done none is complete**: nothing is on kx-test or verified signed in, scores untouched. One test, `integration-contract-1180` (facility outbox), failed once in a full run and once in three solo runs and then passed six times in a row; it is outside these changes and is a timing flake to fix separately.

| ID | Lab status | Evidence | Still open for done |
|---|---|---|---|
| E03 | Suite done, **partial** (Lab only; no leak found) | `tenant-isolation-sweep.e2e.test.ts` (8): every one of the 616 registered routes called as org B with org A's ids (path ids from every A table, so route-by-route), 2xx bodies scanned for A ids and markers, binary replies refused, SHA-256 row checksum of every A table before and after the sweep (writes cannot cross tenants), machine API swept with B's HMAC clients, FHIR, export, print, mobile controls, pinned list of the 33 public routes (a new public route fails the suite), dev-only auth refused outside `AUTH_MODE=dev`. Mutation-checked: removing `orgId` from `getInvoice` makes it fail | Quotas and offboarding job; kx-test run; side finding: `GET /webhooks/providers/:kind` with an unknown kind answers 500 (`LEGACY_MODE[kind] is not iterable`) instead of 404 |
| E31 | Suite done and **three defects fixed**, partial | `ledger-invariants.e2e.test.ts` (14): exact money, double entry, balances equal entries and tables, header equals lines, paid totals, one ledger entry per payment and refund, replays, parallel same-key, bank reconciliation moves no money and a payment matches once. **Found and fixed** (reproduced first): 6 parallel payments with different keys all accepted on one invoice (overpay, lost `paidTotal`), 5 parallel invoices for one order, parallel refunds not bounded by the payment. Fix: `SELECT ... FOR UPDATE` on invoice and order rows, one lock order. Refunds accept an optional `Idempotency-Key` (additive column `Refund.idempotencyKey`) | Clinic ledger adoption is separate; kx-test run; money-path review by a person |
| E46 | Built for electronic-order intake, **partial**, flag OFF | `inbox.e2e.test.ts` (6): `InboxEvent` (additive), claim-then-handle in one transaction, backoff, `DEAD`, 6 parallel duplicates apply once, transient failure answers 503 and applies on the sender's retry, 5 attempts then dead letter with audit, `GET /ops/inbox`, `GET /ops/inbox/summary`, `POST /ops/inbox/replay` (org-scoped, audited, re-runs from the stored payload). Flag `LAB_INBOX_ELECTRONIC_ORDERS=on`; a 4xx answer (contract violation, `DIGEST_CONFLICT`) is returned exactly as before and never queued. Permissions `ops.inbox.read` and `ops.inbox.replay` (owner, director) | Other inbound flows (critical acknowledgements, Kiorex bookings are already idempotent by `sourceRef`); no replay screen; no background retry worker; `@kiorex/engines` 0.2.0 `inboxRunner` not adopted yet (Lab has its own port of the Pharmacy pattern) |
| E48 | Built, **partial** | `audit-integrity.e2e.test.ts` (9) + 3 unit: per-org hash chain over `AuditLog`, append-only `AuditChainSeal` (additive), verify detects an edited row, a deleted row, a back-dated insert, a rewritten seal, a consistently rewritten seal, a rolled-back seal (via an external head hash) and a disabled append-only trigger; 4300-row batch crossing the page size; org independence. `GET /audit-logs/integrity`, `POST /audit-logs/integrity/seal`, permission `audit.verify`, optional sweep `LAB_AUDIT_SEAL_INTERVAL_MIN` (unset = none) | Seal schedule not enabled; head hash must be copied outside the database to defeat an attacker who rewrites the seals too; rows younger than 120 s are not sealed (commit skew), a transaction open longer could still false-alarm; `@kiorex/engines` 0.2.0 `auditChain` not adopted yet (Lab has its own) |
| E50 | Built, **partial** | `observability.e2e.test.ts` (+3), `slo-definitions.node.test.ts` (2): six route classes each with an availability SLO and a latency SLO (95% of requests within 500 ms), `release_tat` from the database (95% released within 60 minutes of signing; overdue unreleased counts against it), burn-rate alerts per class, `GET /ops/slo` keeps its original fields, `GET /ops/slo/metrics` Prometheus text 0.0.4. No new permission or infrastructure | Alert delivery; every target is an unvalidated proposal; latency is sampled (first 500 requests per route per minute) and per process; Lab still holds `api-stats.ts` and `slo.ts` (move to `requestStats`) |
| E22 | Built, flag OFF, **partial** | `safety-rules.e2e.test.ts` (8) + 3 unit (contract `platform/engines/safety-rules.ts`): `SafetyRuleVersion` (additive; DB check of states, one APPROVED per rule), drafts never fire, approval by a different person holding a clinical role with a valid licence (OWNER, supervisor and technologist cannot), older approved version retired, reject and withdraw, baseline of rules already in force (values unchanged), parallel approvals produce one, audited. With `LAB_SAFETY_RULE_APPROVAL=on` the legacy `PUT /analytes/:id/critical-rule` and the delta fields of `PUT /analytes/:id/auto-verification` refuse changed limits (409 `RULE_APPROVAL_REQUIRED`); unchanged values and the enable switch still pass. Permissions `safety.rules.read/propose/approve` | Named clinical approvers; clinical sign-off of the process; the catalogue import (`catalogue-import.service`) stops on a changed critical limit while on; no UI; switch on only after the baseline run |
| E19 | Built, flag OFF, **partial** | `consent.e2e.test.ts` (6) + 3 unit: `ConsentLedgerEntry` (additive, append-only trigger), decision by the shared `@kiorex/engines` `consent.ConsentLedger` rebuilt from rows; purpose `LAB_REFERRAL`, scopes `demographics`, `specimen`, `results`; checked at referral creation, at send, and before results go back (`returnReferralResults`); without consent results are held (`RESULTS_HELD` event, audit) and the performing lab retries with `POST /network/referrals/:id/return-results`; expiry, revocation, wrong patient, wrong partner and wrong scope all deny; org isolation. Off: nothing is read, written or refused (parity test, plus the unchanged 7 lab-network tests). Permissions `consent.read/manage` | Counsel on consent law; the existing patient-consent kinds and the boolean `consentRecorded` are not replaced; no patient-facing consent screen; Clinic consent parity is a Clinic task |

New permissions in the platform registry snapshot: `lab.ops.inbox.read`, `lab.ops.inbox.replay`, `lab.audit.verify`, `lab.safety.rules.read`, `lab.safety.rules.propose`, `lab.safety.rules.approve`, `lab.consent.read`, `lab.consent.manage`. New environment switches (all unset = OFF): `LAB_INBOX_ELECTRONIC_ORDERS`, `LAB_SAFETY_RULE_APPROVAL`, `LAB_CONSENT_CHECK`, `LAB_AUDIT_SEAL_INTERVAL_MIN`. Additive migrations: `refund_idempotency`, `inbox_event`, `audit_chain_seal`, `safety_rule_version`, `consent_ledger`. Contract changes needed in `platform/engines`: none found. Note for the engines owner: `consent.ConsentLedger.check` returns the first matching grant, so two overlapping grants report the earlier id; harmless for the decision.

## Lab, second session: shared-kit adoption and P1 batch (1 Dec 2026, kiorly-lab branch `p0-lab-engines2`, merged to `main` only after the full suites were green; NOT deployed to kx-test)

Run on a private throwaway Postgres (Docker, port 55488); `npx tsc --noEmit` clean. Everything below adopts `@kiorex/engines` 0.2.0 (vendor tarball replaced, lockfile integrity updated); no engine logic was copied into Lab.

| ID | Lab status | Evidence | Open for done |
|---|---|---|---|
| E02 | Parity done, **partial** | `src/auth/policy-parity.node.test.ts` (5) on `policy.parityMismatches`; `route-policy-coverage.e2e.test.ts` on testkit `routePolicy` (634 routes, 43 signed-in-only pinned, stale entries fail). The live RBAC stays the decision point | Service-level checks inside the 43 routes not re-audited; policy engine not the decision point |
| E03 | Sweep moved to testkit `tenantSweep`, **partial** | `tenant-isolation-sweep.e2e.test.ts` (9): crossTenant, low-privilege, widening, coverage and detector-sensitivity from the kit; Lab keeps pinned public routes, HMAC machine API, FHIR/print positive controls, row-unchanged guard. **Found and fixed a 500**: unknown webhook kind on the public GET handshake (now 404) | quotas and offboarding job; kx-test run |
| E31 | Invariants on the kit's exact decimals, **partial** | `ledger-invariants.e2e.test.ts` (15) now compares with testkit `ledger` (sum, eq, cmp, assertExactMoney) instead of float minor units | kx-test run; Clinic ledger |
| E48 | Adopted `auditChain`, **partial** | `src/audit/audit-integrity.service.ts` is only a Prisma `AuditStore` adapter plus the append-only-trigger check; local chain and seal-hash code deleted; `audit-integrity.e2e.test.ts` (9 tamper cases) green. Failure kinds are now the engine's (`HASH_MISMATCH`, `ROW_COUNT_MISMATCH`, `CHECKPOINT_CHAIN_BROKEN`, `SEQ_GAP`). **Hash format changed** (engine canonical form) and the `AuditChainSeal` columns are reused (`sealHash` repeats `chainHash`): safe only because no seal exists anywhere yet (not deployed). Any seal made by the pre-0.2.0 build must be re-sealed | scheduled seal is opt-in only; external anchor of the head hash |
| E27 | Built, policy OFF, **partial** | `po-approval.e2e.test.ts` (5): tiers by PO total from the engine `procurement.requiredApprovals` (default 1/2/3 approvers at 5,000 / 50,000 EGP), `makerChecker` keeps the creator out, send blocked until satisfied, one approval per person, org-scoped. Additive tables `PoApprovalPolicy`, `PurchaseOrderApproval`; permission `po.approve` (finance, owner, director); routes under `/inventory` | no UI; kx-test; Lab central-procurement requests carry no money value, so tiers apply at the PO, not the request |
| E22 | Done by the first Lab session (`46d2da6`); my duplicate dropped | | |

**Contract requests answered; Lab adopted `@kiorex/engines` 0.3.0 and 0.4.0 (vendor tarball 0.4.0, lockfile updated):**

| ID | Lab status | Evidence | Open for done |
|---|---|---|---|
| E50 | On the shared `requestStats`, **partial** | `modules/observability/api-stats.ts` deleted, only `process-stats.ts` (the instance) stays; `requestStats.ApiStats.latencyCounts` is the engine's; observability unit and e2e (14) green; duplicate detector: Lab duplicates baseline emptied | alert delivery, OpenTelemetry (stack decision); kx-test |
| E46 | On the shared `inboxRunner`, **partial**, flag OFF | `src/inbound/inbound-inbox.service.ts` is `PrismaInboxStore` + the permanent-answer rule (HTTP below 500 rethrown, nothing recorded) + dead-letter audit hook; claim, backoff, dead letter and replay logic deleted; `inbox.e2e.test.ts` (6) and electronic-order e2e green unchanged apart from the backoff import | Clinic and Radiology; no replay screen; kx-test |
| E07 | Built on `configStore.ConfigRunner`, **partial**, nothing reads it | additive `ConfigEntry`; `/config` (keys, resolve, set, unset; `settings.manage` to write); four registered keys, one locked (medical validation); `config-layers.e2e.test.ts` (4): precedence, locks, typed and bounded values, isolation, audit | a feature must opt in by key; settings migration plan |
| E06 | On the shared `flagGate`, **partial** | `FeatureFlagsService.evaluate` and `evaluateEntitlement` call the engine; snapshot types and the safety-control error are the engine's; the existing `feature-flags.node.test.ts` (parity) and `flags-off.e2e.test.ts` green | other products; shared guard |

- **E10 (waits on clinical review of merge rules, by design)**: adopting the patient-identity engine means choosing merge and unmerge rules for patients, which the plan marks as needing clinical review first. Not built.
- **E32 extensions**: platform settlement and bank feed sit behind the funds-flow counsel gate. Lab's own reconciliation is already built (earlier commit). Not built.

**Built in the second batch (all additive, flags or policy OFF by default):**

| ID | Lab status | Evidence | Open for done |
|---|---|---|---|
| E44 | Suite done, **partial** | `common/state-machines.node.test.ts` (7, with fast-check properties: procurement request table terminal states, reachability, review cannot be skipped; order status is a pure monotone function) and `test/state-machines.e2e.test.ts` (3): out-of-order specimen, report and purchase-order steps are refused with the stored state unchanged. Pinned behaviour: `POST /orders/:id/medical-validate` with no TECH_VALIDATED results answers 201 with an empty list (a no-op, no state change) | other domains (appointments, home collection); kx-test |
| E24 | Built, policy OFF, **partial** | `price-approval.e2e.test.ts` (5): while the org policy is on, `PUT /price-lists/:id/prices` parks a `PriceChangeRequest` and a different person with `price.approve` applies it (engine `makerChecker`); the live price does not move on a request; additive tables `PriceApprovalPolicy`, `PriceChangeRequest`; routes under `/price-approvals`. Roles: finance, branch manager, owner, director | no UI; B2B account discount and package price changes are not gated (only price-list prices); kx-test |
| E49 | Integrity suite done and **one defect fixed**, partial | `reporting-integrity.e2e.test.ts` (4): volume and revenue-by-branch totals equal the source rows (exact decimals), organisation isolation, branch scope. **Defect:** a lab-restricted user could request any report for another lab of the same organisation with `?labId=`; now 403 `LAB_NOT_ALLOWED` (verified: the test fails without the fix). Pinned: a user with no lab assignment sees the whole organisation (by design) | other report kinds not each reconciled; no warehouse (decision pending) |

New permissions for the platform registry snapshot: `lab.po.approve`, `lab.price.approve`.

### Clinic follow-ups (1 Dec 2026, Clinic `main` a299e124 and `kiorex` beafe454, `[skip ci]`, NOT deployed)

* **E31-G1 fixed.** `POST /billing/split-payments` takes the opt-in `Idempotency-Key` (same header as `POST /patients`): a retry returns the first result and posts nothing, parallel retries post once, the same key with a different request is a 409, no header = unchanged. Additive migration `20270318100000_split_payment_idempotency` (3 nullable columns + unique index, no backfill). The new tests fail without the fix (4 failures) and pass with it. Money-path suites 382/382, money-coverage gate exit 0, full integration 1123 pass 0 fail. **Still open:** no client sends the header yet; kx-test.
* **E48 baseline store and daily job built, flag OFF.** Port with an S3 adapter (`audit-digests/<tenant>/<day>.json` in the existing `S3_UPLOAD_BUCKET`, write-once, ids and hashes only) and a local-file adapter; one run per UTC day at 02:00 behind `AUDIT_INTEGRITY_ENABLED`; compares the database with the stored digests, logs `TAMPERING_SUSPECTED`, never stores new evidence on a failing chain; `GET /admin/audit-integrity/stored`. Tests: both adapters, the unauthorised path (logged and skipped), no store, schedule, and a tampered row (edit, delete, back-dated insert) detected. **Operator must add IAM** to the API task role: `s3:PutObject` and `s3:GetObject` on `<bucket>/audit-digests/*`, `s3:ListBucket` on the bucket with prefix `audit-digests/*`; nothing was changed in infra. **Not verified:** the S3 adapter has only run against a fake client (never real S3); cost of the daily full re-read on a very large audit table; kx-test.
* Unit 1826 (1824 pass, 0 fail), `tsc` clean; the Dockerfile and dependencies are unchanged since the earlier image build and boot check.

## Radiology and Dental adoption evidence (1 Dec 2026, kiorly-radiology `main` `ce086d5`, pushed with `[skip ci]`, NOT deployed)

One commit per engine, additive migrations, flag or permission gated, every new switch OFF. Verified on a throwaway PostgreSQL 17 in Docker on port 55437 (never :5433, never a live database): Radiology API 183 tests (161 pass, 22 skipped because the browser tooling is absent, 0 fail; baseline was 123 with 101 pass), Dental API 104 (103 pass, 1 skipped, 0 fail; baseline 67), architecture suite 10, `tsc --noEmit` clean for the whole workspace. No OpenAPI file exists in this repository, so none was regenerated. Radiology and Dental have **no deploy path** (no `deploy.yml`, no kx-test release), so nothing was deployed and nothing is verified signed in: **against the definition of done no engine below is complete**, and no score is re-issued.

**Update (1 Dec 2026, kiorly-radiology `3bf4200`):** the first push (`ce086d5`) carried product-local copies of the engines; they are replaced. Radiology and Dental now vendor `@kiorex/engines` 0.2.0 and use `auditChain` (E48, `PgAuditStore`, migrations 011 / 005; the 007 / 003 checkpoint tables are superseded and unused), `inboxRunner` (E46, `PgInboxStore`), `requestStats` (E50), `makerChecker` (E22) and `policy.parityMismatches` (E02). Only storage adapters, gates and domain handlers remain locally; `test/engine-fitness.test.ts` (archFitness P1, D1, empty baseline, mutation-checked) fails on a pasted copy. Differences to the first design: seals cover rows older than a 5 minute margin instead of using an advisory lock; the separate latency SLO is dropped (the report carries p50/p95/p99); a malformed inbound event is dead-lettered by a thin wrapper because the runner has no permanent-failure notion (candidate contract request: `PermanentError` support in `inboxRunner`). Not adopted: the testkit sweeps (tenantSweep, routePolicy, ledger) need OpenAPI or Nest, which this repository does not have; the existing sweep, ledger and route suites stay as domain fixtures (candidate contract request: a testkit sweep over a plain route table). Verified: Radiology API 181 tests (159 pass, 22 skipped, 0 fail), Dental API 103 (102 pass, 1 skipped), architecture 16 (14 pass, 2 skipped), `tsc` clean, throwaway Postgres on :55437.

| ID | Radiology | Dental | Status | Evidence | Still open for done |
|---|---|---|---|---|---|
| E03 | sweep of every registered route (133 routes, each with every id of tenant A, staff and patient token) plus a database sweep | same (about 156 routes) | **partial**: suites done | `tenant-isolation-sweep.e2e.test.ts` in both apps: no leak found; A's rows byte-identical afterwards; every table is RLS or on a reviewed allow-list. Real defect fixed: Radiology answered 500 for malformed input (missing column, wrong type, unknown marketplace level), now 400 `INVALID_INPUT`. Dental ops test no longer hard-codes :5433 | quotas and offboarding job; kx-test run |
| E31 | payments, charges, invoices | invoices and receipts | **partial** | `ledger-invariants.e2e.test.ts`: seeded random sequences with invariants recomputed from rows after every step, replay and concurrency, and a test that the checker detects corruption. Real defect fixed: a replayed refund (same key) after the first exhausted the payment answered `REFUND_EXCEEDS_PAID`; non-integer refund amounts refused. Migration 006 adds a NOT VALID CHECK on payment arithmetic | no money moves here (Radiology and Dental never hold funds); kx-test run |
| E48 | checkpoints, verify, seal (007) | same (003) | **partial** | `audit-chain.e2e.test.ts` (6 each): edit, consistent rewrite plus re-hash (caught by the checkpoint), deletion, refusal to seal a broken chain, tick reports broken orgs, permission, isolation. Sealing runs under the audit advisory lock (no margin) | seal schedule is opt-in (`RM_AUDIT_SEAL_MINUTES`, `KD_AUDIT_SEAL_MINUTES`) and not running anywhere; an external anchor for the head hash (an owner who can rewrite both tables can still rewrite both); verification screen |
| E50 | `GET /v1/ops/slo`, `rm_slo_burn_rate`, 2 alert rules | `GET /v1/ops/slo`, `kd_slo_burn_rate`, 2 alert rules | **partial** | `slo.e2e.test.ts`: burn maths, windows, probes excluded, platform-admin only, gauges on `/metrics`; the existing alert-vs-metric tests cover the new rules | alert delivery, OpenTelemetry, fleet-wide windows (stack decision); counts are per process |
| E02 | role table vs policy engine, route coverage | same | **partial** | `policy-parity.node.test.ts`, `route-policy-coverage.e2e.test.ts`: every dev role x every manifest permission decides the same; every route refuses no token; with no permission only `GET /v1/me` is open (Radiology), none (Dental); separation-of-duties facts pinned; manifest and code agree in both directions | the engine is not the decision point (live permission check kept); department scope stays live-only; Lab and Clinic parity are theirs |
| E46 | inbound inbox, retry, dead letter, audited replay (008) | not applicable (no inbound events) | **partial** | `inbound-inbox.e2e.test.ts` (8): idempotency, out-of-order convergence, backoff and dead-letter at 5, permanent failures dead at once, replay needs permission, reason, a dead event, is audited; handler writes roll back with its failure; service identity only; isolation; HTTP | flag `radiology.inbound_inbox` OFF with no sender wired (the Kiorex platform does not deliver yet); no replay screen; the outbox side is unchanged |
| E18 | consumer of the Clinic `RadiologyReferralIssued / Superseded / Cancelled` (contract 1.19.0) into `referral_intake` | n/a | **partial, blocked on FD-08** | same file: cancellation is a tombstone, older versions never overwrite newer, consent token stored as a hash | FD-08 (cross-tenant consumer contract decision) is open; it is an announcement only and does not replace the claim with the patient's reference; no UI |
| E22 | screening rule versions with maker-checker (009) | not built | **partial** | `safety-rule-approval.e2e.test.ts` (5). Gap found: `screening_rules` was ordinary configuration whose reviewer text any `radiology.admin` could type. With flag `radiology.safety.rule_approval` ON only versions approved by a different radiologist or screening clinician with a verified credential and an unexpired licence fire; author = approver is also refused by a CHECK; each decision records the rule versions | OFF; named clinical approvers; switching ON stops an existing tenant's configured rules until re-approved; no UI; Dental's sterilization policy has the same self-declared `approvedBy` (not built) |
| E14 | queue (010) | queue (004) | **partial** | `queue.e2e.test.ts` (9 each): priority with aging, six parallel callers get six patients (a first `SKIP LOCKED` version starved other callers: found and replaced), local-day numbering (Cairo), anonymous board | flags `radiology.queue`, `dental.queue` OFF; no display screen or patient notification; Dental fixes the zone at Africa/Cairo |
| E13 | invariants | invariants | **partial** | `scheduling-invariants.e2e.test.ts` (5 each). Real defects fixed: Dental booked one dentist into three chairs at once under parallel requests (per-dentist advisory lock); overlapping parallel bookings of one machine or chair could deadlock in the exclusion constraint and answer 500 about one run in six (per-machine and per-chair lock; leftover deadlocks now answer 409 `CONFLICT_RETRY`) | the plan's actual step, a shared room / equipment resource model across verticals, needs the scheduling design decision |
| E17 | parity suite with the Lab release rules | n/a | **partial** | `release-parity.e2e.test.ts` (6). Real defect fixed: releasing an already released report answered `CANNOT_RELEASE`, so a retry after a lost response failed; it is now a replay. Known gap pinned in a test: Lab can revoke a released result, Radiology cannot | live PACS; clinical-governance decision for report revocation |
| E10 | already adopted before this programme (`patient-identity.ts`, `@kiorex/patient-identity` 0.1.1, existing e2e) | not adopted | **no change** | nothing new built | clinical review of merge and unmerge rules |
| E47, E45, E15, E30, E38 | not built | not built | **blocked** | E47 needs scanner infrastructure; E45 a vendor PACS and a real stack; E15 a cross-product contract version; E30 and E38 vendor contracts | the outside items |

New permissions for the platform registry snapshot (committed): `radiology.audit.verify`, `radiology.inbox.deliver`, `radiology.inbox.replay`, `radiology.queue.manage`, `radiology.safety.rule.approve`, `dental.audit.verify`, `dental.queue.manage`. New launch-locked flags: `radiology.inbound_inbox`, `radiology.queue`, `radiology.safety.rule_approval`, `dental.queue`. Contract changes needed in `platform/engines`: none found. Two things the shared kit should absorb: the queue ordering rule (priority with aging and a compare-and-set claim) is a candidate engine for Clinic and Lab waiting rooms; the per-resource advisory lock plus 40P01 mapping is a candidate for the scheduling contract (E13).

## Contract requests from Pharmacy (2 Dec 2026, for eng-shared)

Pharmacy is on `@kiorex/engines` 0.2.0 (`6afd66f`): audit chain, inbox runner, stats/SLO, maker-checker (E22 and E24 use `decideMakerChecker`) and policy parity come from the package. Pharmacy will add only thin adapters (tables, routes, permission, OFF-by-default policy). These engines have no contract yet, so Pharmacy has written no code for them:

| ID | Contract wanted (pure logic + port) | Pharmacy adapter once it exists |
|---|---|---|
| E06 | Flag evaluation with plan entitlement, dependencies, launch-lock and safety-control refusal, replacing the three product copies (G-03) | Keep `FeatureFlagsService` as the port implementation (snapshot cache) |
| E33 | Subscription and entitlement adapter contract (G-04) | Existing `subscription` module becomes the port implementation |
| E44 | Deterministic state-machine runner (states, guards, audit hook) | Order, PO and dispensing status tables |
| E49 | Report definition + grouping/aggregation contract over a read port | The 32 existing reports registered against it |
| E23 | Catalogue sync contract (versioned items, tombstones) | Catalogue import/reference sync |
| E26 | Stock-ledger invariants (Pharmacy and Lab ledgers) | Existing `StockLedger` |
| E28 | Fulfilment/delivery SLA timer contract | Kiorex order SLA fields |
| E07 | `configStore.ConfigRunner` exists in 0.3.0: Pharmacy's `config.service.ts` should become its `ConfigStore` adapter once Pharmacy vendors 0.3.0 | Pending the 0.3.0 vendoring by eng-shared |


## Provider adapter evidence (1 Dec 2026, kiorex-platform `prov/adapters`)

Full write-up, config keys, flags and the exact outside inputs: `PROVIDER_ADAPTERS.md`. Status for every row is **BUILT, FIXTURE_TESTED, flags OFF, never verified against a real provider**; no engine calls a port yet.

| Engine | Built behind a port | Tests (this session) | Still needs from outside |
|---|---|---|---|
| E30 Pay | Paymob, Fawry, card, InstaPay, Stripe test mode, Kiorex Pay already in `src/pay` (not rebuilt); now visible on the provider ops page as a bridged channel | 292 existing unit tests across pay, messaging, channel-config, common/providers pass | vendor contracts and sandbox payments (FD-04), funds-flow counsel gate |
| E38 / E39 | SMS, email, WhatsApp already in `src/messaging`; push (FCM v1, Expo, APNs) built now over the shared runtime | push 4 | vendor accounts, templates, sender ids, Apple and Firebase credentials |
| E16 (support) | e-signature: DocuSign v2.1, CSC API v2, fixture; results always `legalValidity: NOT_ASSESSED` | esign 4 | counsel decision per document class; a licensed trust service provider. eRx unchanged: OFF, never described as integrated |
| E01 / E10 | Egyptian NID structure check plus contract-defined partner adapter with signed webhook; OTP via Twilio Verify and a Kiorex-generated hashed-code adapter | identity 8 | NID partner contract, sandbox, allow-list, counsel lawful basis; Verify service or live SMS channel |
| E09 | KYC (Onfido-style) and licence registry (contract-defined); recommendations only, ops decides | kyc 4 | KYC vendor account; registry agreement |
| E34 | insurance eligibility and claims on FHIR R4 | insurance 5 | each insurer's specification, contract, sandbox |
| E45 | PACS (DICOMweb QIDO/STOW, Orthanc), lab analysers (HL7 v2 MLLP, ASTM) | pacs 5, lab 5 | real PACS on a private link; analyser vendor specifications; MLLP/ASTM listener process |
| E47 | malware scanning (clamd INSTREAM, VirusTotal hash lookup), fail closed | malware 4 | clamd service; upload path not yet calling the port |
| E32 | bank feeds (Berlin Group XS2A, camt.053 and MT940 files) | bank 6 | bank onboarding or file delivery; SFTP client; counsel gate for settlement |
| shared | runtime (retry, breaker, idempotency, audit, provenance, webhook signatures), config extension, ops API, 6 additive tables | core and config 18; integration 9 (real app and Postgres) | nothing |
