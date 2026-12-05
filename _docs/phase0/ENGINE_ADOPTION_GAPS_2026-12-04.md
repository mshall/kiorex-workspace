# Engine adoption gaps (5 Dec 2026, Dental REAL_GAP closure)

*Originally generated 4 Dec 2026 from `platform/traceability/` remote tips. Updated 5 Dec 2026 after Dental closed E10/E20/E22/E27/E32 (IMPORT_PROVEN) and the Dental csv-writer R12 role duplicate. Static analysis: an adopted cell means the code is there and imported, not that it ran, is enabled or is deployed.*

## Result

| Run | Engines with a missing product | Missing marks | By product |
|---|---|---|---|
| Before (workspace d16f9d9, 4 Dec 02:26, PATH_SIGNATURE only) | 46 | 143 | R 36, N 33, D 33, P 12, PP 11, L 10, KX 4, C 4 |
| Detector fix (workspace ab72beb, morning) | 10 | 13 | D 5, R 3, L 2, PP 2, P 1 |
| Mid-day (dental tip `1b2a6061`) | 5 | 5 | D 5 |
| Now | 0 | 0 | — |

Of the original 143 marks: 109 were detector errors (fixed), 21 NOT_REQUIRED (required-product lists corrected with reasons in `curated/adoption-classification.mjs`) and 13 REAL_GAPs. Products then closed those 13 by importing the shared package: E20:R and E32:R (Radiology), E32:P (Pharmacy), E31:L and E34:L (Lab), E48:PP and E50:PP (Passport), E33:R (Radiology on `@kiorly/commerce-kernel` 0.1.x), and E10:D / E20:D / E22:D / E27:D / E32:D (Dental).

## REAL_GAP: none open

Dental closed the last five cells on 4 Dec 2026 (flags stay OFF; no rule set / curated catalogue / bank feed ships until founder/clinical gates):

| Engine | Dental tip (adoption commit) | Shared import | Tests |
|---|---|---|---|
| E10 Patient Identity | `2991544` | `@kiorex/patient-identity` (`identity.ts`: `rankCandidates`, `blindIndex`, tokens) | `identity.e2e.test.ts` |
| E20 Clinical Terminology | `38793cf` | `@kiorex/engines` `terminology` + signed `DENTAL_PROCEDURE_CURATED` feed | `terminology.e2e.test.ts` |
| E22 Clinical Safety | `38793cf` | `@kiorex/engines` `safetyRules` (draft never fires; clinical maker-checker) | `safety.e2e.test.ts` |
| E27 Procurement | `edce658` | `@kiorex/engines` `procurement` + `makerChecker` (PO from reorder list) | `procurement.e2e.test.ts` |
| E32 Reconciliation | `edce658` | `@kiorex/engines` `reconcile` (Kiorly Pay payouts ↔ bank lines) | `reconcile.e2e.test.ts` |

`curated/adoption-classification.mjs` no longer lists these as REAL_GAP; `fitness-baseline.json` `adoption` already includes `D` for each.

## Local re-implementations of shared engine work (R12 ratchet)

Two detectors, both ratcheted in `fitness-baseline.json` (a new finding fails `check.mjs`, a fixed one must be removed):

1. **Same name** (`localDuplicates`): a function defined in product source under the exact name of an exported `@kiorex/engines` function.
2. **Same role** (`localRoleDuplicates`): code that does a shared engine's job under any name. CSV writer: doubles quotes in a cell and joins cells with a delimiter, in a file that does not use `csvWriter` or `ledgerExport`. XLSX writer: OOXML parts plus zip creation (or a spreadsheet library's write call), in a file that does not use `xlsxWriter`; readers (unzip only) do not count.

Dental R12 role duplicate closed 5 Dec 2026: `apps/dental-api/src/money.ts` now uses `@kiorex/engines` `csvWriter` (`6cc1695`).

| Product | Role | File | Owner |
|---|---|---|---|
| C | csv-writer | `apps/api/src/admin/integration-failure-admin.service.ts` | close-clinic |
| C | csv-writer | `apps/api/src/growth/provider-marketing/statements.logic.ts` | close-clinic |
| C | csv-writer | `apps/api/src/kiorex/commission-collections.service.ts` | close-clinic |
| C | csv-writer | `apps/api/src/kiorex/commission-statement.ts` | close-clinic |
| KX | csv-writer | `apps/api/scripts/loinc-import-helper.mjs` | close-platform |
| KX | csv-writer | `apps/api/src/commissions/commission-collect.ts` | close-platform |
| KX | csv-writer | `apps/api/src/control-plane/flags.service.ts` | close-platform |
| KX | csv-writer | `apps/api/src/finance-documents/finance-documents.ts` | close-platform |
| KX | csv-writer | `apps/api/src/growth/analytics/export.service.ts` | close-platform |
| KX | csv-writer | `apps/api/src/growth/corporate/corporate-report-export.ts` | close-platform |
| KX | csv-writer | `apps/api/src/growth/rewards/reward-finance.service.ts` | close-platform |
| KX | csv-writer | `apps/api/src/leads/lead-csv.ts` | close-platform |
| KX | csv-writer | `apps/api/src/messaging/whatsapp/wa-templates.ts` | close-platform |
| KX | csv-writer | `apps/api/src/pay/pay-reconcile.service.ts` | close-platform |
| KX | csv-writer | `apps/api/src/reference-catalogue/reference-catalogue.service.ts` | close-platform |
| KX | csv-writer | `apps/ops/src/lib/format.ts` | close-platform |
| L | csv-writer | `apps/api/src/modules/business/exports.service.ts` | close-lab |
| P | csv-writer | `apps/api/src/modules/insurance/insurance.service.ts` | close-pharmacy |
| P | csv-writer | `apps/web/src/features/catalogue-maintenance/maintenance.logic.ts` | close-pharmacy |
| R | csv-writer | `apps/api/src/ris.ts` | close-rad-dental |

| Product | Function (same name) | Shared module | File |
|---|---|---|---|
| C | `outcomeStats` | `followup-reminders` | `apps/api/src/billing/no-show-guarantee.ts` |
| C | `parseTrueType` | `pdf-document` | `apps/api/src/billing-platform/bilingual-pdf.ts` |
| C | `shapeArabic` | `arabic-text` | `apps/api/src/billing-platform/bilingual-pdf.ts` |
| C | `minorToDecimal` | `xlsx-writer` | `apps/api/src/billing-platform/payment-gateways/kiorly-pay.gateway.ts` |
| KX | `parseSecretRef` | `secret-store` | `apps/api/src/channel-config/secret-ref.ts` |
| KX | `looksLikeSecretValue` | `secret-store` | `apps/api/src/channel-config/secret-ref.ts` |
| KX | `parseTrueType` | `pdf-document` | `apps/api/src/commissions/bilingual-pdf.ts` |
| KX | `shapeArabic` | `arabic-text` | `apps/api/src/commissions/bilingual-pdf.ts` |
| KX | `enterpriseApplicationDraft` | `provider-onboarding` | `apps/api/src/partner-onboarding/guided-onboarding.ts` |
| KX | `stableJson` | `audit-chain` | `apps/api/src/seo-settings/seo-settings.schema.ts` |
| L | `formatBits` | `qr-code` | `apps/api/src/modules/specimens/qr.ts` |
| R | `transition` | `provider-onboarding` | `apps/api/src/queue.ts` |
| R | `documentHash` | `pdf-document` | `packages/radiology-domain/src/referral.ts` |
| PP | `verifySignature` | `provider-webhook` | `apps/kiorly-site/src/seo-settings.ts` |

Dental has **no** same-name R12 entries (only low-similarity name collisions such as appointment `transition`, not ratcheted).

## How adoption is measured

Basis per cell, strongest first: IMPORT_PROVEN (runtime import of an `@kiorex/engines` module, a KVF module or a shared package such as `@kiorly/commerce-kernel`, with the vendored version) > WORKSPACE_MANIFEST (E05) > PATH_SIGNATURE (two or more files) > CONTENT_SIGNATURE (product-local by design). Nurse inherits Clinic (ADR-031); Radiology and Dental are credited through KVF; Dental is its own repository (ADR-107).

Closing a REAL_GAP: delete its entry in `curated/adoption-classification.mjs`, regenerate, and add the product to `fitness-baseline.json` `adoption` (R12 ratchet up).

## Audited commits (Dental closure)

| Repo | Tip |
|---|---|
| kiorly-dental | `6cc1695` (csvWriter R12); adoption SHAs `2991544` / `38793cf` / `edce658` |
| workspace `adoption-classification` | REAL_GAP entries for E10:D–E32:D removed (comment dated 4 Dec 2026) |
