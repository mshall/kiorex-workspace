# Maturity matrix (Phase 0, wave 0)

Generated from `engine-inventory.json`. Scores are initial assessor estimates (brief section 22 weights); evidence is code presence plus existing docs, not new test runs, except where stated. No engine is marked complete.

## Count by status

| Status | Count |
|---|---|
| BLOCKED | 1 |
| EXISTING_DUPLICATED | 4 |
| EXISTING_ENHANCEMENT_REQUIRED | 24 |
| EXISTING_MATURE | 11 |
| EXISTING_PARTIAL | 12 |
| FOUNDATION_ONLY | 2 |
| MISSING | 1 |

## Engines

| ID | Engine | Status | Score | Phase | Key paths | Gaps / notes |
|---|---|---|---|---|---|---|
| E01 | Identity/Authentication | EXISTING_ENHANCEMENT_REQUIRED | 72 | P0-A | kiorex-account/apps/dev-idp; kiorex-account/packages/unified-login; kiorly-clinics-management/apps/api/src/auth | Passport OIDC+SCIM+backchannel logout exist; per-product auth modules duplicated (Lab 1228, Pharmacy 1272 lines); Passport MFA switch is founder-only (guide s16). |
| E02 | Authorization | EXISTING_PARTIAL | 62 | P0-A | kiorly-clinics-management/apps/api/src/scope-of-practice; kiorly-lab/apps/api/src/auth/rbac.ts; kiorly-pharmacy/apps/api/src/auth/permission | RBAC per product; Clinic uses roles not permissions; no shared ABAC/policy engine; default-deny verified per product only. |
| E03 | Multi-Tenancy | EXISTING_ENHANCEMENT_REQUIRED | 70 | P0-A | tenantId in 543 Clinic, 356 Pharmacy, 329 Lab non-test files | Row-level tenantId everywhere; no cross-product isolation suite; quotas/offboarding not proven. |
| E04 | Organization Management | EXISTING_PARTIAL | 66 | P0-A | kiorly-clinics-management/apps/api/src/clinics; kiorly-clinics-management/apps/api/src/onboarding; kiorex-platform/apps/api/src/onboarding-i | Org and branch exist; department/group only as attributes (CAPABILITY_OWNERSHIP R-P0-2). |
| E05 | Module and Vertical Registry | EXISTING_MATURE | 82 | P0-A | platform/registry; kiorly-radiology/packages/vertical-framework | KVF 1.2.0, 5 verticals + scaffold, 24 registry/fitness tests pass (after this session's snapshot repair). |
| E06 | Entitlement and Feature Flag | EXISTING_ENHANCEMENT_REQUIRED | 74 | P0-A | kiorex-contracts/flags/catalogue.json; kiorly-clinics-management/apps/api/src/feature-flags; kiorly-clinics-management/apps/api/src/entitlem | Central catalogue; flag gate copied 3 times (719 lines, G-03). |
| E07 | Configuration | EXISTING_PARTIAL | 64 | P0-A | _docs/CONFIGURATION_CATALOG.md; kiorly-clinics-management/apps/api/src/config; _docs/registry | Catalogue and registry exist; explicit global>country>org>branch>user precedence not one engine. |
| E08 | Localization | EXISTING_ENHANCEMENT_REQUIRED | 70 | P0-A | apps/web i18n parity tests; _docs/DESIGN_SYSTEM_KIOREX_KIORLY.md | AR/EN+RTL strong; country tax/terminology Egypt-only. |
| E09 | Provider Onboarding | EXISTING_MATURE | 80 | P0-A | kiorex-platform/apps/api/src/partner-onboarding; kiorly-clinics-management/apps/api/src/clinician-verification; kiorly-clinics-management/ap | Join requests, maker-checker, license verification; manual verification with audit exists. |
| E10 | Patient Identity | EXISTING_ENHANCEMENT_REQUIRED | 76 | P0-A | kiorex-patient-identity; kiorly-clinics-management/apps/api/src/patient-identity; _docs/identity | Engine package 0.1.2, adopted by Clinic; Lab/Pharmacy/Radiology adoption and merge/unmerge review pending (handoff s39). |
| E11 | Patient Management | EXISTING_DUPLICATED | 68 | P0-A | kiorly-clinics-management/apps/api/src/patients; kiorly-lab patients; kiorly-pharmacy customers | Per-product registries by design; shared matching contract only. |
| E12 | Clinical Records | EXISTING_ENHANCEMENT_REQUIRED | 74 | P0-A | kiorly-clinics-management/apps/api/src/clinical; kiorly-clinics-management/apps/api/src/encounters | EMR strong; FHIR export absent in Clinic (0 FHIR files); Passport foundation exists. |
| E13 | Scheduling | EXISTING_ENHANCEMENT_REQUIRED | 76 | P0-A | kiorly-clinics-management/apps/api/src/scheduling; kiorly-clinics-management/apps/api/src/appointments; kiorly-clinics-management/apps/api/s | Concurrency/holds/waitlist e2e (12,13); no equipment/room shared resource across verticals yet. |
| E14 | Queue Management | EXISTING_MATURE | 72 | P0-A | kiorly-clinics-management/apps/api/src/front-desk; kiorly-lab modules/reception | Front desk queue in Clinic and Lab. |
| E15 | Clinical Order Engine | EXISTING_DUPLICATED | 64 | P0-A | Clinic ClinicalOrder; Lab orders; Pharmacy prescriptions | Three order shapes; generic order reference only (CAPABILITY_OWNERSHIP). Radiology referral handoff added (contracts 1.19.0). |
| E16 | Prescription Engine | EXISTING_ENHANCEMENT_REQUIRED | 80 | P0-A | kiorex-erx-core; _docs/erx/ERX_BACKLOG.md | Signing, verify, cancel/supersede, relay built; erx-signing session active; never marketed as legally valid without written confirmation. |
| E17 | Diagnostic Results | EXISTING_MATURE | 82 | P0-A | kiorly-lab modules/critical,release,analysis-qc; kiorly-radiology/packages/radiology-domain | Lab critical results, corrections, verification v2; radiology reporting BUILD. |
| E18 | Referral | EXISTING_ENHANCEMENT_REQUIRED | 70 | P0-A | kiorly-clinics-management/apps/api/src/marketplace; kiorex-contracts ReferralIssued | Referral events exist; cross-tenant ReferralIssued receive blocked on consumer contract (FD-08). |
| E19 | Consent and Data Sharing | EXISTING_ENHANCEMENT_REQUIRED | 72 | P0-A | kiorly-clinics-management/apps/api/src/compliance; kiorex-platform/apps/api/src/trust; kiorex-platform/apps/api/src/records | Consent in all products (98 Clinic files); no single consent engine; RADIOLOGY_REFERRALS consent added. |
| E20 | Clinical Terminology | EXISTING_PARTIAL | 62 | P0-A | kiorex-platform/apps/api/src/reference-catalogue; _docs/LLM_HANDOFF.md s30 | EDA medicine list and LOINC lab catalogue (ADR-063); no ICD/SNOMED service; licensing controls not verified. |
| E21 | Care Pathway | EXISTING_PARTIAL | 45 | P0-B | kiorly-clinics-management/apps/api/src/nurse; care-plan-requests | Care plans for home/nurse only; foundation. |
| E22 | Clinical Safety | EXISTING_ENHANCEMENT_REQUIRED | 72 | P0-A | kiorly-pharmacy modules/clinical; kiorex-platform/apps/api/src/safety | Interaction/allergy checks in Pharmacy; rule approval/versioning workflow not proven. |
| E23 | Catalog | EXISTING_ENHANCEMENT_REQUIRED | 72 | P0-A | kiorex-platform/apps/api/src/catalog; kiorly-lab modules/catalogue; kiorly-pharmacy modules/catalogue | Per-product catalogues. |
| E24 | Pricing | EXISTING_ENHANCEMENT_REQUIRED | 72 | P0-A | plan-prices (Lab, Pharmacy); kiorly-clinics-management/apps/api/src/plans | Plan prices with second approver (s23); country/branch price lists per product. |
| E25 | Commerce Order | EXISTING_MATURE | 78 | P0-A | kiorex-platform/apps/api/src/pharmacy; kiorex-platform/apps/api/src/lab; kiorex-platform/apps/api/src/channels | Marketplace orders, refunds, cancel e2e 04,05,07. |
| E26 | Inventory | EXISTING_DUPLICATED | 70 | P0-A | kiorly-pharmacy modules/inventory; kiorly-lab modules/inventory | Two implementations (A-P1-3); not consolidated by design now. |
| E27 | Procurement | EXISTING_PARTIAL | 55 | P0-A | kiorly-pharmacy modules/purchasing; kiorly-lab modules/central-procurement | Per-product; B2B extension points only. |
| E28 | Fulfillment | EXISTING_ENHANCEMENT_REQUIRED | 70 | P0-A | kiorly-clinics-management/apps/api/src/home-visits; kiorly-pharmacy modules/marketplace; kiorex-platform/apps/api/src/homecare | Delivery, home collection, field safety. |
| E29 | Billing and Invoicing | EXISTING_DUPLICATED | 72 | P0-A | kiorly-clinics-management/apps/api/src/billing; kiorly-clinics-management/apps/api/src/invoices; kiorly-lab modules/business | Per-product invoices; export-only (ADR-011); Egypt e-invoice not asserted (no-tax-authority tests). |
| E30 | Kiorly Pay | EXISTING_ENHANCEMENT_REQUIRED | 74 | P0-A | kiorex-platform/apps/api/src/pay; kiorex-pay-contract | Orchestration, webhooks, breaker, reconcile exist; Paymob/Fawry adapters in 4 repos (G-01); no real provider live (FD-04); never simulate success. |
| E31 | Financial Ledger | EXISTING_ENHANCEMENT_REQUIRED | 74 | P0-A | kiorex-platform/apps/api/src/pay/ledger.ts; kiorex-platform/apps/api/src/pay/pay-ledger.ts | Ledger module with unit tests in platform; Clinic/Pharmacy/Lab ledger-like code counted 46/46/28 files; single ledger invariants suite not run this session. |
| E32 | Reconciliation and Settlement | EXISTING_PARTIAL | 64 | P0-A | kiorex-platform/apps/api/src/pay/pay-reconcile.service.ts | Reconcile service exists; bank-statement matching and maker-checker settlement need counsel gate (funds-flow decision 26 Nov). |
| E33 | Subscription | EXISTING_MATURE | 80 | P0-A | kiorly-clinics-management/apps/api/src/subscriptions; kiorly-*/subscription | Plans, kernel adapters (duplicated Lab/Pharmacy). |
| E34 | Insurance and Claims | FOUNDATION_ONLY | 35 | P0-B | kiorly-pharmacy modules/claims; kiorly-clinics-management/apps/api/src/billing-platform | Contracts/port only; no insurer connectivity. |
| E35 | Commission and Revenue Sharing | BLOCKED | 66 | P0-A | kiorex-platform/apps/api/src/commissions; kiorly-clinics-management/apps/api/src/revenue-share | Built; activation blocked by counsel gate and FD-10. |
| E36 | Marketplace | EXISTING_MATURE | 82 | P0-A | kiorex-platform apps/api; kiorex-platform apps/web | Booking golden path e2e 03; Kiorly remains operational source of truth. |
| E37 | Search | EXISTING_ENHANCEMENT_REQUIRED | 66 | P0-A | kiorex-platform/apps/api/src/catalog; kiorex-platform/apps/api/src/public-site | Search P95 < 500 ms not measured at scale. |
| E38 | Notification | EXISTING_ENHANCEMENT_REQUIRED | 70 | P0-A | kiorex-platform/apps/api/src/messaging; kiorly-clinics-management/apps/api/src/messaging; _docs/KX-24 | Adapters/mock; real providers blocked (FD-04). |
| E39 | Communication | EXISTING_PARTIAL | 60 | P0-A | kiorly-clinics-management/apps/api/src/messaging; kiorly-clinics-management/apps/api/src/telehealth | WhatsApp inbound, telehealth P2P. |
| E40 | CRM and Engagement | FOUNDATION_ONLY | 55 | P0-B | kiorex-platform/apps/api/src/growth; kiorex-platform/apps/api/src/engagement; kiorly-clinics-management/apps/api/src/growth | Growth/campaigns exist (e2e 25-39). |
| E41 | Ratings and Reputation | EXISTING_MATURE | 74 | P0-A | REVIEW_* events; kiorex-platform/apps/api/src/engagement | Verified review invitation and reply events. |
| E42 | AI Orchestration | EXISTING_PARTIAL | 50 | P0-A | kiorex-platform/apps/api/src/ai-gateway; kiorly-clinics-management/apps/api/src/clinic-ai; kiorly-lab modules/ai-assist | Per-product gateways; 1 prompt-injection reference in platform; no agent registry or evaluation harness; clinical AI forced disabled by manifest rule. |
| E43 | Knowledge and RAG | MISSING | 15 | P0-B |  | No access-controlled RAG found. |
| E44 | Workflow and Business Rules | EXISTING_ENHANCEMENT_REQUIRED | 70 | P0-A | vertical-framework/state-machine.ts | Deterministic state machines per domain; no generic engine, by design. |
| E45 | Integration and Interoperability | EXISTING_ENHANCEMENT_REQUIRED | 72 | P0-A | kiorex-contracts; kiorly-lab modules/fhir,analyzers,integration; kiorly-radiology/packages/interop-fhir,adapters | Versioned contracts + compat gate; Lab HL7/FHIR, radiology DICOM; DICOM server/PACS live integration pending (radiology-pacs-drive session). |
| E46 | Event and Messaging | EXISTING_ENHANCEMENT_REQUIRED | 70 | P0-A | outbox in 4 repos (543 lines) | Outbox x4 (G-02); inbox/dedupe in Clinic only; DLQ only in Lab; no controlled replay found. |
| E47 | Document and Media | EXISTING_ENHANCEMENT_REQUIRED | 66 | P0-A | kiorly-clinics-management/apps/api/src/storage | Malware scanning not verified. |
| E48 | Audit and Compliance | EXISTING_ENHANCEMENT_REQUIRED | 72 | P0-A | kiorly-clinics-management/apps/api/src/audit; kiorly-*/audit | Hash-chain/tamper terms in 4-6 files per product; audit copied 3 times. |
| E49 | Reporting and Analytics | EXISTING_ENHANCEMENT_REQUIRED | 72 | P0-A | kiorly-clinics-management/apps/api/src/reports; kiorly-lab modules/analytics; kiorex-platform/apps/api/src/analytics | Per-product. |
| E50 | Observability | EXISTING_PARTIAL | 58 | P0-A | kiorly-lab modules/observability; _docs/lab/LAB_ARCHITECTURE | Lab SLI definitions (ADR-085); OTel/SLO stack not workspace-wide. |
| V01 | Clinic | EXISTING_MATURE | 85 | BETA |  |  |
| V02 | Pharmacy | EXISTING_MATURE | 78 | BUILD |  |  |
| V03 | Laboratory | EXISTING_MATURE | 82 | BUILD |  |  |
| V04 | Radiology | EXISTING_PARTIAL | 62 | BUILD |  |  |
| V05 | Dental | EXISTING_PARTIAL | 58 | BUILD |  |  |
