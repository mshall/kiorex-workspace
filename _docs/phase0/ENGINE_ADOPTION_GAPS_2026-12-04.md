# Engine adoption gaps (4 Dec 2026)

*Generated from `platform/traceability/` at the remote tips listed below (snapshot method: `git archive` of each repo's upstream after `git fetch`; no shared checkout touched). Static analysis: an adopted cell means the code is there and imported, not that it ran, is enabled or is deployed.*

## Result

| | Engines with a missing product | Missing marks | By product |
|---|---|---|---|
| Before (workspace d16f9d9, 4 Dec 02:26, PATH_SIGNATURE only) | 46 | 143 | R 36, N 33, D 33, P 12, PP 11, L 10, KX 4, C 4 |
| After (this regeneration) | 10 | 13 | D 5, R 3, L 2, PP 2, P 1 |

The 143 marks resolve as: **109 DETECTOR_ERROR** (fixed: the cell is adopted and is now detected), **21 NOT_REQUIRED** (required-product list corrected, reason below), **13 REAL_GAP** (listed below). Of the 109 detector errors, 46 are now proven by an import, 33 are Nurse cells inheriting Clinic, 23 are product-local engines found by code identifiers, 5 by path and 2 by the workspace KVF manifest.

## How adoption is measured now

Each engine x product cell carries a basis, strongest first:

1. **IMPORT_PROVEN**: product source (not tests, not type-only) imports a module of `@kiorex/engines`, a KVF module (`@kiorly/vertical-framework` tarball or, inside kiorly-radiology, its source) or a shared package (`@kiorex/contracts`, `pay-contract`, `erx-core`, `patient-identity`, `@kiorly/field-visit`, `@kiorly/commerce-kernel`). The cell records the vendored version. Mapping: `platform/traceability/curated/adoption-sources.mjs`.
2. **WORKSPACE_MANIFEST** (E05 only): the product's vertical manifest is registered in the workspace KVF registry (`platform/registry/manifests`, ADR-096).
3. **PATH_SIGNATURE**: two or more source files match the engine's path signature (`curated/engine-defs.mjs`).
4. **CONTENT_SIGNATURE**: two or more source files carry the engine's code identifiers, for engines a product owns locally by design (tenancy, organisations, permissions, localization and similar).

Nurse inherits the Clinic cell (edition, ADR-031). Radiology and Dental are credited through KVF. Dental is read from its own repository `kiorly-dental` (ADR-107). BUILT cells by basis: IMPORT_PROVEN 134, PATH_SIGNATURE 115, INHERITED_FROM_CLINIC 48, CONTENT_SIGNATURE 23, WORKSPACE_MANIFEST 3.

## REAL_GAP: product needs the engine and has a local copy or nothing

| Engine | Product | Current local code | Shared package and version to adopt | Size | Owning session |
|---|---|---|---|---|---|
| E31 Financial Ledger | L | kiorly-lab apps/api/src/modules/business/billing.service.ts and providers/kiorly-pay-events.service.ts (invoices and payments, no balanced posting) | a balanced E31 ledger (the KVF `ledger` pattern or the platform pay-ledger port) written in the same transaction as each payment, refund and invoice (Gate D) (product pins @kiorex/engines 0.9.1; source 0.13.2) | M | close-lab |
| E34 Insurance and Claims | L | none: Lab invoices carry no payer, eligibility or claim (modules/business/billing.service.ts) | @kiorex/engines insuranceCore (payer registry, contracted prices, eligibility, claims), as Pharmacy, Radiology and Dental import it (product pins @kiorex/engines 0.9.1; source 0.13.2) | M | close-lab |
| E32 Reconciliation and Settlement | P | kiorly-pharmacy shift cash-up only (kernel-adapter/local/local-kernel.ts); no bank statement matching | @kiorex/engines reconcile (bank statement matching with maker-checker close), as Lab adopted in modules/business (product pins @kiorex/engines 0.13.2; source 0.13.2) | M | close-pharmacy |
| E20 Clinical Terminology | R | kiorly-radiology packages/radiology-domain/src/modalities.ts and priors.ts (local modality and procedure codes) | @kiorex/engines terminology (code lookup) fed by the Kiorex reference catalogue, as Pharmacy and Lab do through catalogue/reference/reference-sync.ts (product pins @kiorex/engines 0.13.1; source 0.13.2) | M | close-rad-dental (wc-radiology) |
| E32 Reconciliation and Settlement | R | kiorly-radiology apps/api/src/online-payments.ts (Kiorly Pay intents and receipts; payouts never matched to invoices) | @kiorex/engines reconcile over Kiorly Pay payout and bank lines (product pins @kiorex/engines 0.13.1; source 0.13.2) | M | close-rad-dental (wc-radiology) |
| E33 Subscription | R | none: Radiology declares the subscription capability in its manifest (radiology-domain/src/manifest.ts) but has no plan activation, renewal or Lite downgrade | the Kiorly subscription kernel used by Lab and Pharmacy (@kiorly/commerce-kernel adapters, billing port) or the Clinic billing-platform API (product pins @kiorex/engines 0.13.1; source 0.13.2) | M | close-rad-dental (wc-radiology) |
| E10 Patient Identity | D | kiorly-dental apps/dental-api/src/patients.ts (own registry, no matching or blind-index tokens) | @kiorex/patient-identity (0.1.x: matchRecords, blind-index tokens, import planner) (product pins @kiorex/engines 0.13.1; source 0.13.2) | M | dental-prod (wc-dental) |
| E20 Clinical Terminology | D | kiorly-dental packages/dental-domain/src/procedures.ts, treatment-plan.ts (local procedure codes) | @kiorex/engines terminology fed by the Kiorex reference catalogue (product pins @kiorex/engines 0.13.1; source 0.13.2) | M | dental-prod (wc-dental) |
| E22 Clinical Safety | D | kiorly-dental packages/dental-domain/src/patient-profile.ts (allergies, conditions, medications, anticoagulant: stored, no rule evaluation), apps/dental-api/src/wc-clinical.ts | @kiorex/engines safetyRules (versioned rule sets with approval) for allergy and anticoagulant alerts before procedures and prescriptions (product pins @kiorex/engines 0.13.1; source 0.13.2) | M | dental-prod (wc-dental) |
| E27 Procurement | D | kiorly-dental apps/dental-api/src/wc-practice.ts (inventory-core reorder list, no purchase order) | @kiorex/engines procurement (+ makerChecker) for consumable purchase orders from the reorder list (product pins @kiorex/engines 0.13.1; source 0.13.2) | S | dental-prod (wc-dental) |
| E32 Reconciliation and Settlement | D | kiorly-dental apps/dental-api/src/online-payments.ts (same as Radiology) | @kiorex/engines reconcile over Kiorly Pay payout and bank lines (product pins @kiorex/engines 0.13.1; source 0.13.2) | M | dental-prod (wc-dental) |

By owner: close-lab: E31:L, E34:L; close-pharmacy: E32:P; close-rad-dental (wc-radiology): E20:R, E32:R, E33:R; dental-prod (wc-dental): E10:D, E20:D, E22:D, E27:D, E32:D.

Closed 4 Dec 2026: E48:PP and E50:PP (kiorex-account 2b6231b: dev-idp audit log sealed by `auditChain` over a Postgres AuditStore, verify-then-seal, pre-chain rows link-checked then sealed over; `requestStats` + `slo` per-route latency and availability SLO behind /api/ops/slo). BUILT and FIXTURE_TESTED, not deployed.

## NOT_REQUIRED: required-product lists corrected

| Engine | Product | Reason |
|---|---|---|
| E06 Entitlement and Feature Flag | PP | Passport exposes no Kiorex feature-flagged capability; its policy switches (MFA policy, public mode, promotion mode) are configuration (E07), and products evaluate the flag catalogue |
| E12 Clinical Records | L | Lab keeps no encounter or chart: its clinical output is the result report, owned by E17 Diagnostic Results |
| E19 Consent and Data Sharing | PP | data-sharing consent is owned by each product and the Kiorex vault; Passport's consent is OIDC protocol consent (first-party auto-grant, interactions.ts) and terms acceptance is audited |
| E23 Catalog | PP | Passport sells and lists nothing |
| E25 Commerce Order | R | Radiology sells scheduled examinations: booking (E13, KVF scheduling) plus invoice (E29); there is no goods order or quote |
| E25 Commerce Order | D | Dental sells scheduled procedures and treatment plans: booking (E13) plus invoice and instalments (E29); there is no goods order |
| E27 Procurement | C | a general clinic keeps no stock or supplier purchasing (engine intended 'as needed'); nurse supplies are recorded as expenses |
| E35 Commission and Revenue Sharing | R | deferred: marketplace payments (model B) are refused until founder decision FD-R05 (listing, price display, commission), so no commission is charged (online-payments.ts) |
| E35 Commission and Revenue Sharing | D | deferred: marketplace payments (model B) are refused until founder decision FD-R05, as in Radiology (online-payments.ts) |
| E42 AI Orchestration | P | deferred: AI orchestration is launch-gated and clinical AI is OFF by default; Pharmacy has no approved AI feature (re-add when an AI flag is approved) |
| E42 AI Orchestration | R | deferred: S22 dictation is launch-locked OFF (contracts 1.56.0) and clinical AI is OFF by default |
| E42 AI Orchestration | D | deferred: S22 dictation and dental.ai are launch-locked OFF; clinical AI is OFF by default |
| E43 Knowledge and RAG | KX | no RAG engine exists (reference primitive only) and no product feature needs one; founder decision pending on whether RAG is in launch scope |
| E43 Knowledge and RAG | C | as E43:KX |
| E43 Knowledge and RAG | L | as E43:KX |
| E43 Knowledge and RAG | P | as E43:KX |
| E43 Knowledge and RAG | R | as E43:KX |
| E43 Knowledge and RAG | D | as E43:KX |
| E44 Workflow and Business Rules | PP | Passport has no domain workflow beyond protocol and account states; maker-checker approvals live in the products and the Kiorex ops console |
| E47 Document and Media | PP | Passport stores no documents or media |
| E49 Reporting and Analytics | PP | Passport has no business reporting; sign-in metrics belong to observability (E50) |

## Local re-implementations of shared engine functions (candidates)

Functions defined in product source under the exact name of an exported `@kiorex/engines` function (10+ characters). Some are name collisions (generic names such as `transition`, `stableJson`, `verifySignature`); the Arabic shaping and PDF font parsing copies in Clinic and Kiorex and the QR encoder in Lab look like real copies of `arabic-text`, `pdf-document` and `qr-code`. These are ratcheted: a new one fails `check.mjs` R12.

| Product | Function | Shared module | File |
|---|---|---|---|
| C | `outcomeStats` | `followup-reminders` | `apps/api/src/billing/no-show-guarantee.ts` |
| C | `parseTrueType` | `pdf-document` | `apps/api/src/billing-platform/bilingual-pdf.ts` |
| C | `shapeArabic` | `arabic-text` | `apps/api/src/billing-platform/bilingual-pdf.ts` |
| C | `minorToDecimal` | `xlsx-writer` | `apps/api/src/billing-platform/payment-gateways/kiorly-pay.gateway.ts` |
| KX | `parseSecretRef` | `secret-store` | `apps/api/src/channel-config/secret-ref.ts` |
| KX | `looksLikeSecretValue` | `secret-store` | `apps/api/src/channel-config/secret-ref.ts` |
| KX | `parseTrueType` | `pdf-document` | `apps/api/src/commissions/bilingual-pdf.ts` |
| KX | `shapeArabic` | `arabic-text` | `apps/api/src/commissions/bilingual-pdf.ts` |
| KX | `stableJson` | `audit-chain` | `apps/api/src/seo-settings/seo-settings.schema.ts` |
| L | `formatBits` | `qr-code` | `apps/api/src/modules/specimens/qr.ts` |
| R | `transition` | `claims` | `apps/api/src/queue.ts` |
| R | `documentHash` | `pdf-document` | `packages/radiology-domain/src/referral.ts` |
| PP | `verifySignature` | `provider-webhook` | `apps/kiorly-site/src/seo-settings.ts` |

## Fitness ratchet (check.mjs R12)

`node platform/traceability/check.mjs` fails when a required engine x product cell is missing without a REAL_GAP or NOT_REQUIRED classification, when an adopted cell in `fitness-baseline.json` `adoption` is no longer adopted (regression), when a new adoption is not yet recorded there (ratchet up), or when a new local re-implementation of a shared engine function appears (`localDuplicates`). Closing a REAL_GAP therefore needs two edits: delete its entry in `curated/adoption-classification.mjs` and add the product to `adoption` after regeneration.

## Audited commits

| Repo | Upstream tip | Local checkout |
|---|---|---|
| kiorly-clinic | `a3c4a9de` (origin/main) | `2ae35430` |
| kiorex-platform | `0c6fb45b` (origin/main) | `6ac88516` |
| kiorly-pharmacy | `a15d6fef` (origin/main) | `5b5d8449` |
| kiorly-lab | `6418f263` (origin/main) | `8ccbffb3` |
| kiorly-radiology | `666554c6` (origin/main) | `a10c6169` |
| kiorly-dental | `f9039a09` (origin/main) | `b8ecf2fc` |
| kiorex-account | `c4235cd7` (origin/main) | `529738fa` |
| kiorex-erx-core | `5a36f7db` (origin/main) | `5a36f7db` |
| kiorex-patient-identity | `104865c8` (origin/main) | `957a246a` |
| kiorex-pay-contract | `b64dbd6d` (origin/main) | `578d8fba` |
| kiorly-staff-app | `606cc4cb` (origin/main) | `a8e0b649` |
| kiorex-contracts | `edb7e890` (origin/main) | `c90fa2c8` |
| workspace-root | `363fa09d` (origin/main) | `363fa09d` |

Regenerate: see `platform/traceability/README.md` (`snapshot.mjs`, `scan-*.mjs`, `build.mjs`, `render-handbook.mjs`, `check.mjs`).

## Update, 4 Dec 2026 afternoon (regenerated at the tips below)

REAL_GAP count: **6** (was 13). Closed since the morning run, now import-proven: E20:R and E32:R (kiorly-radiology ec65eb2), E32:P (kiorly-pharmacy a925df8), E31:L and E34:L (kiorly-lab 181d57a), E48:PP and E50:PP (Passport on @kiorex/engines 0.10.1). `@kiorly/commerce-kernel` 0.1.0 is mapped (E06, E24, E31, E33); no product imports it yet, so E33:R stays open until Radiology adopts it.

| Engine | Product | Owner | Size |
|---|---|---|---|
| E10 Patient Identity | D | dental-prod | M |
| E20 Clinical Terminology | D | dental-prod | M |
| E22 Clinical Safety | D | dental-prod | M |
| E27 Procurement | D | dental-prod | S |
| E32 Reconciliation and Settlement | D | dental-prod | M |
| E33 Subscription | R | close-rad-dental | M |

Detector changes in this run: generic identifiers such as `e.type` no longer resolve to every same-named string in a repo (94 false event names from the Clinic's new vertical-events emitter); `provider-onboarding` (E09) mapped; Passport pins read from `apps/*/package.json`. New ratchet entries, each with its reason in `fitness-baseline.json` gapRefs: VerticalVisitOutcome (registered with a Kiorex consumer, no product producer yet), `feedback.rating_push` (outbox job), Kiorex `enterpriseApplicationDraft` (the shared provider-onboarding engine was extracted from it; Kiorex should import the engine).

Tips: kiorly-clinic `d7f63581`, kiorex-platform `452020b9`, kiorly-pharmacy `a925df88`, kiorly-lab `181d57a2`, kiorly-radiology `ec65eb26`, kiorly-dental `1b2a6061`, kiorex-account `2b6231b4`, kiorex-erx-core `5a36f7db`, kiorex-patient-identity `104865c8`, kiorex-pay-contract `b64dbd6d`, kiorly-staff-app `606cc4cb`, kiorex-contracts `203b0658`, workspace-root `a4239a06`.
