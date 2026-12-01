# Final per-engine scores (Phase 0, 1 Dec 2026)

**How to read this.** A score is a 0-100 maturity estimate for the engine as it exists today, not a go-live decision. Only engines with an executed test or measurement in this programme are labelled TESTED; every other score is the wave-0 assessor ESTIMATE, carried over unchanged because no new evidence exists. Nothing here was verified in a real environment, so no engine is marked complete.

Engines: 50. TESTED: 21 (E02, E03, E05, E07, E19, E20, E21, E22, E27, E30, E31, E32, E34, E37, E38, E40, E42, E43, E46, E47, E50). ESTIMATE only: 29. Mean score, all engines: 69.9. Mean, TESTED engines: 66.0.

Rules used: (1) a score moves only with an executed test or measurement: up to 4 points for a hardening or measurement; up to 6 for a reference engine that is built and tested but not yet adopted by any product, and up to 10 once a product adopts part of it with its own tests (E50, E32), 14 for E27 where two features were adopted with end-to-end tests; 15 for an engine that did not exist at all (E43); (2) a gap that is a legal, regulator, vendor or real-environment item caps the score, code cannot offset it; (3) duplicated code (G-01..G-08) is not consolidated, so duplicated engines keep their wave-0 score.

| ID | Engine | Status | Wave-0 | Final | Delta | Evidence level | Evidence | Main gap |
|---|---|---|---|---|---|---|---|---|
| E01 | Identity/Authentication | EXISTING_ENHANCEMENT_REQUIRED | 72 | 72 | 0 | ESTIMATE | none added for this engine | Passport OIDC+SCIM+backchannel logout exist; per-product auth modules duplicated (Lab 1228, Pharmacy 1272 lines); Passport MFA switch is founder-only  |
| E02 | Authorization | EXISTING_PARTIAL | 62 | 68 | +6 | TESTED this programme | platform/engines/policy.ts: default-deny, explicit deny wins, cross-tenant never, maker-checker (7 assertions in one test) | RBAC per product; Clinic uses roles not permissions; no shared ABAC/policy engine; default-deny verified per product only. |
| E03 | Multi-Tenancy | EXISTING_ENHANCEMENT_REQUIRED | 70 | 72 | +2 | TESTED this programme | platform tenancy structural test (every Prisma model scoped or on the reviewed GLOBAL list; platform suite 46/46); tenant-scoped idempotency unique indexes present after  | Row-level tenantId everywhere; no cross-product isolation suite; quotas/offboarding not proven. |
| E04 | Organization Management | EXISTING_PARTIAL | 66 | 66 | 0 | ESTIMATE | none added for this engine | Org and branch exist; department/group only as attributes (CAPABILITY_OWNERSHIP R-P0-2). |
| E05 | Module and Vertical Registry | EXISTING_MATURE | 82 | 82 | 0 | TESTED this programme | registry and fitness tests pass (24; platform suite 46/46) | KVF 1.2.0, 5 verticals + scaffold, 24 registry/fitness tests pass (after this session's snapshot repair). |
| E06 | Entitlement and Feature Flag | EXISTING_ENHANCEMENT_REQUIRED | 74 | 74 | 0 | ESTIMATE | none added for this engine | Central catalogue; flag gate copied 3 times (719 lines, G-03). |
| E07 | Configuration | EXISTING_PARTIAL | 64 | 70 | +6 | TESTED this programme | platform/engines/config-resolver.ts: user>branch>org>country>global, locks, canSet (tested) | Catalogue and registry exist; explicit global>country>org>branch>user precedence not one engine. |
| E08 | Localization | EXISTING_ENHANCEMENT_REQUIRED | 70 | 70 | 0 | ESTIMATE | none added for this engine | AR/EN+RTL strong; country tax/terminology Egypt-only. |
| E09 | Provider Onboarding | EXISTING_MATURE | 80 | 80 | 0 | ESTIMATE | none added for this engine | Join requests, maker-checker, license verification; manual verification with audit exists. |
| E10 | Patient Identity | EXISTING_ENHANCEMENT_REQUIRED | 76 | 76 | 0 | ESTIMATE | none added for this engine | Engine package 0.1.2, adopted by Clinic; Lab/Pharmacy/Radiology adoption and merge/unmerge review pending (handoff s39). |
| E11 | Patient Management | EXISTING_DUPLICATED | 68 | 68 | 0 | ESTIMATE | none added for this engine | Per-product registries by design; shared matching contract only. |
| E12 | Clinical Records | EXISTING_ENHANCEMENT_REQUIRED | 74 | 74 | 0 | ESTIMATE | none added for this engine | EMR strong; FHIR export absent in Clinic (0 FHIR files); Passport foundation exists. |
| E13 | Scheduling | EXISTING_ENHANCEMENT_REQUIRED | 76 | 76 | 0 | ESTIMATE | none added for this engine | Concurrency/holds/waitlist e2e (12,13); no equipment/room shared resource across verticals yet. |
| E14 | Queue Management | EXISTING_MATURE | 72 | 72 | 0 | ESTIMATE | none added for this engine | Front desk queue in Clinic and Lab. |
| E15 | Clinical Order Engine | EXISTING_DUPLICATED | 64 | 64 | 0 | ESTIMATE | none added for this engine | Three order shapes; generic order reference only (CAPABILITY_OWNERSHIP). Radiology referral handoff added (contracts 1.19.0). |
| E16 | Prescription Engine | EXISTING_ENHANCEMENT_REQUIRED | 80 | 80 | 0 | ESTIMATE | none added for this engine | Signing, verify, cancel/supersede, relay built; erx-signing session active; never marketed as legally valid without written confirmation. |
| E17 | Diagnostic Results | EXISTING_MATURE | 82 | 82 | 0 | ESTIMATE | none added for this engine | Lab critical results, corrections, verification v2; radiology reporting BUILD. |
| E18 | Referral | EXISTING_ENHANCEMENT_REQUIRED | 70 | 70 | 0 | ESTIMATE | none added for this engine | Referral events exist; cross-tenant ReferralIssued receive blocked on consumer contract (FD-08). |
| E19 | Consent and Data Sharing | EXISTING_ENHANCEMENT_REQUIRED | 72 | 76 | +4 | TESTED this programme | platform/engines/consent.ts: purpose-bound, expiry, immediate revocation, append-only ledger (tested) | Consent in all products (98 Clinic files); no single consent engine; RADIOLOGY_REFERRALS consent added. |
| E20 | Clinical Terminology | EXISTING_PARTIAL | 62 | 68 | +6 | TESTED this programme | platform/engines/terminology.ts: licence gate, reviewed mappings only, Arabic search (tested) | EDA medicine list and LOINC lab catalogue (ADR-063); no ICD/SNOMED service; licensing controls not verified. |
| E21 | Care Pathway | EXISTING_PARTIAL | 45 | 51 | +6 | TESTED this programme | platform/engines/pathway.ts: guards, cycle check (a test found and fixed a crash on unknown steps), overdue (tested) | Care plans for home/nurse only; foundation. |
| E22 | Clinical Safety | EXISTING_ENHANCEMENT_REQUIRED | 72 | 76 | +4 | TESTED this programme | platform/engines/safety-rules.ts: maker-checker, clinical approver, version retire (tested) | Interaction/allergy checks in Pharmacy; rule approval/versioning workflow not proven. |
| E23 | Catalog | EXISTING_ENHANCEMENT_REQUIRED | 72 | 72 | 0 | ESTIMATE | none added for this engine | Per-product catalogues. |
| E24 | Pricing | EXISTING_ENHANCEMENT_REQUIRED | 72 | 72 | 0 | ESTIMATE | none added for this engine | Plan prices with second approver (s23); country/branch price lists per product. |
| E25 | Commerce Order | EXISTING_MATURE | 78 | 78 | 0 | ESTIMATE | none added for this engine | Marketplace orders, refunds, cancel e2e 04,05,07. |
| E26 | Inventory | EXISTING_DUPLICATED | 70 | 70 | 0 | ESTIMATE | none added for this engine | Two implementations (A-P1-3); not consolidated by design now. |
| E27 | Procurement | EXISTING_PARTIAL | 55 | 69 | +14 | TESTED this programme | platform/engines/procurement.ts reference (tested) ADOPTED in Pharmacy: three-way match plus PO approval tiers (off by default, new tables, send gate, edit voids approval | Per-product; B2B extension points only. |
| E28 | Fulfillment | EXISTING_ENHANCEMENT_REQUIRED | 70 | 70 | 0 | ESTIMATE | none added for this engine | Delivery, home collection, field safety. |
| E29 | Billing and Invoicing | EXISTING_DUPLICATED | 72 | 72 | 0 | ESTIMATE | none added for this engine | Per-product invoices; export-only (ADR-011); Egypt e-invoice not asserted (no-tax-authority tests). |
| E30 | Kiorly Pay | EXISTING_ENHANCEMENT_REQUIRED | 74 | 74 | 0 | TESTED this programme | MockPayment adapter tests (idempotent replay, decline, org scope); no real provider ever called | Orchestration, webhooks, breaker, reconcile exist; Paymob/Fawry adapters in 4 repos (G-01); no real provider live (FD-04); never simulate success. |
| E31 | Financial Ledger | EXISTING_ENHANCEMENT_REQUIRED | 74 | 74 | 0 | TESTED this programme | 2,500 concurrent duplicate-key writes created exactly 500 rows (local Postgres); ledger invariants suite still not run | Ledger module with unit tests in platform; Clinic/Pharmacy/Lab ledger-like code counted 46/46/28 files; single ledger invariants suite not run this se |
| E32 | Reconciliation and Settlement | EXISTING_PARTIAL | 64 | 74 | +10 | TESTED this programme | platform/engines/reconcile.ts reference (tested) ADOPTED in Lab as bank reconciliation: CSV import, auto and manual match, exceptions, maker-checker close, audited; match | Reconcile service exists; bank-statement matching and maker-checker settlement need counsel gate (funds-flow decision 26 Nov). |
| E33 | Subscription | EXISTING_MATURE | 80 | 80 | 0 | ESTIMATE | none added for this engine | Plans, kernel adapters (duplicated Lab/Pharmacy). |
| E34 | Insurance and Claims | FOUNDATION_ONLY | 35 | 41 | +6 | TESTED this programme | platform/engines/claims.ts: state machine, idempotent submit, one insurer call (mock port only; no insurer) | Contracts/port only; no insurer connectivity. |
| E35 | Commission and Revenue Sharing | BLOCKED | 66 | 66 | 0 | ESTIMATE | none added for this engine | Built; activation blocked by counsel gate and FD-10. |
| E36 | Marketplace | EXISTING_MATURE | 82 | 82 | 0 | ESTIMATE | none added for this engine | Booking golden path e2e 03; Kiorly remains operational source of truth. |
| E37 | Search | EXISTING_ENHANCEMENT_REQUIRED | 66 | 68 | +2 | TESTED this programme | GET /catalogue/drugs?q= local k6: 100 users P95 84 ms, 0% failed; 1,000 users P95 660 ms with 31.4% connection failures (single process); not representative of production | Search P95 < 500 ms not measured at scale. |
| E38 | Notification | EXISTING_ENHANCEMENT_REQUIRED | 70 | 70 | 0 | TESTED this programme | MockNotifier tests (opt-out suppression before send); real providers blocked (FD-04) | Adapters/mock; real providers blocked (FD-04). |
| E39 | Communication | EXISTING_PARTIAL | 60 | 60 | 0 | ESTIMATE | none added for this engine | WhatsApp inbound, telehealth P2P. |
| E40 | CRM and Engagement | FOUNDATION_ONLY | 55 | 60 | +5 | TESTED this programme | platform/engines/engagement.ts: opt-out and consent respected, tenant isolated, rate cap (tested) | Growth/campaigns exist (e2e 25-39). |
| E41 | Ratings and Reputation | EXISTING_MATURE | 74 | 74 | 0 | ESTIMATE | none added for this engine | Verified review invitation and reply events. |
| E42 | AI Orchestration | EXISTING_PARTIAL | 50 | 56 | +6 | TESTED this programme | platform/engines/ai-orchestration.ts + earlier MockModel: registry, PHI guard, injection screening, eval harness (tested) | Per-product gateways; 1 prompt-injection reference in platform; no agent registry or evaluation harness; clinical AI forced disabled by manifest rule. |
| E43 | Knowledge and RAG | MISSING | 15 | 30 | +15 | TESTED this programme | platform/engines/rag.ts: access filter before ranking, tenant/audience/clinical, citations (tested); lexical only, no embeddings, no product adoption | No access-controlled RAG found. |
| E44 | Workflow and Business Rules | EXISTING_ENHANCEMENT_REQUIRED | 70 | 70 | 0 | ESTIMATE | none added for this engine | Deterministic state machines per domain; no generic engine, by design. |
| E45 | Integration and Interoperability | EXISTING_ENHANCEMENT_REQUIRED | 72 | 72 | 0 | ESTIMATE | none added for this engine | Versioned contracts + compat gate; Lab HL7/FHIR, radiology DICOM; DICOM server/PACS live integration pending (radiology-pacs-drive session). |
| E46 | Event and Messaging | EXISTING_ENHANCEMENT_REQUIRED | 70 | 74 | +4 | TESTED this programme | Pharmacy inbox + DLQ + org-scoped replay, 4 real-Postgres tests incl. 10 concurrent duplicates -> effect once; no business flow calls it yet | Outbox x4 (G-02); inbox/dedupe in Clinic only; DLQ only in Lab; no controlled replay found. |
| E47 | Document and Media | EXISTING_ENHANCEMENT_REQUIRED | 66 | 66 | 0 | TESTED this programme | AES-GCM auth-tag length fixed in 6 places with regression test (tamper detection); malware scanning still unverified | Malware scanning not verified. |
| E48 | Audit and Compliance | EXISTING_ENHANCEMENT_REQUIRED | 72 | 72 | 0 | ESTIMATE | none added for this engine | Hash-chain/tamper terms in 4-6 files per product; audit copied 3 times. |
| E49 | Reporting and Analytics | EXISTING_ENHANCEMENT_REQUIRED | 72 | 72 | 0 | ESTIMATE | none added for this engine | Per-product. |
| E50 | Observability | EXISTING_PARTIAL | 58 | 68 | +10 | TESTED this programme | platform/engines/slo.ts reference (tested) + ADOPTED in Lab as GET ops/slo from process-local stats (2 tests, Lab 438/438); fleet availability and OpenTelemetry stack sti | Lab SLI definitions (ADR-085); OTel/SLO stack not workspace-wide. |
| V01 | Clinic | EXISTING_MATURE | 85 | 85 | 0 | ESTIMATE | Pharmacy 366/366, Lab API 434/434, gateway 174/174 unit suites (V02, V03); others not run |  |
| V02 | Pharmacy | EXISTING_MATURE | 78 | 78 | 0 | ESTIMATE | Pharmacy 366/366, Lab API 434/434, gateway 174/174 unit suites (V02, V03); others not run |  |
| V03 | Laboratory | EXISTING_MATURE | 82 | 82 | 0 | ESTIMATE | Pharmacy 366/366, Lab API 434/434, gateway 174/174 unit suites (V02, V03); others not run |  |
| V04 | Radiology | EXISTING_PARTIAL | 62 | 62 | 0 | ESTIMATE | Pharmacy 366/366, Lab API 434/434, gateway 174/174 unit suites (V02, V03); others not run |  |
| V05 | Dental | EXISTING_PARTIAL | 58 | 58 | 0 | ESTIMATE | Pharmacy 366/366, Lab API 434/434, gateway 174/174 unit suites (V02, V03); others not run |  |
| X-HOMECARE | Home Care PoC (non-production) | FOUNDATION_ONLY | n/a | n/a | n/a | TESTED (extensibility proof) | platform extensibility 5/5; 20/30 shared capabilities; 18 lines domain logic; 0 product files changed | non-production PoC, not scored |

## What stops engines scoring higher

- **Real-environment proof (Gate F):** no restore with RTO/RPO, scaled load, write-path load or failover on a real stack; caps E37, E46, E49, E50 and every engine's operability.
- **Counsel, regulator, clinical (Gate G):** E16 (eRx legal validity), E32 and E35 (funds flow, commission), E34 (insurance), E19 (consent law), E12 (clinical safety sign-off).
- **Vendor and provider (FD-04):** E30, E38, E39 run on mock or sandbox only; no real payment, SMS, email or WhatsApp provider is live.
- **Duplicated code (G-01..G-08):** E01, E06, E11, E15, E26, E29, E33, E48 keep separate copies per product; consolidation is design work, not done.
- **Missing or thin:** E43 (access-controlled RAG) does not exist; E34 and E40 are foundations only; E21 covers home and nurse care plans only.

These scores do not change the verdict: NO-GO for an unconditional baseline; conditional continuation of the existing Egypt pilot only, restricted features off.
