# Engine adoption gaps (4 Dec 2026, regenerated)

*Generated from `platform/traceability/` at the remote tips listed at the end (snapshot method: `git archive` of each repo's upstream after `git fetch`; no shared checkout touched). Static analysis: an adopted cell means the code is there and imported, not that it ran, is enabled or is deployed. This file replaces the morning version and its afternoon update.*

## Result

| Run | Engines with a missing product | Missing marks | By product |
|---|---|---|---|
| Before (workspace d16f9d9, 4 Dec 02:26, PATH_SIGNATURE only) | 46 | 143 | R 36, N 33, D 33, P 12, PP 11, L 10, KX 4, C 4 |
| Detector fix (workspace ab72beb, morning) | 10 | 13 | D 5, R 3, L 2, PP 2, P 1 |
| Now | 5 | 5 | D 5 |

Of the original 143 marks: 109 were detector errors (fixed), 21 NOT_REQUIRED (required-product lists corrected with reasons in `curated/adoption-classification.mjs`) and 13 REAL_GAPs. Since then the products closed 8 of those gaps by importing the shared package: E20:R and E32:R (Radiology), E32:P (Pharmacy), E31:L and E34:L (Lab), E48:PP and E50:PP (Passport), and E33:R (Radiology on `@kiorly/commerce-kernel` 0.1.x).

## REAL_GAP: product needs the engine and has a local copy or nothing

| Engine | Product | Current local code | Shared package to adopt | Size | Owning session |
|---|---|---|---|---|---|
| E10 Patient Identity | D | kiorly-dental apps/dental-api/src/patients.ts (own registry, no matching or blind-index tokens) | @kiorex/patient-identity (0.1.x: matchRecords, blind-index tokens, import planner) (product pins @kiorex/engines 0.13.4) | M | dental-prod (wc-dental) |
| E20 Clinical Terminology | D | kiorly-dental packages/dental-domain/src/procedures.ts, treatment-plan.ts (local procedure codes) | @kiorex/engines terminology fed by the Kiorex reference catalogue (product pins @kiorex/engines 0.13.4) | M | dental-prod (wc-dental) |
| E22 Clinical Safety | D | kiorly-dental packages/dental-domain/src/patient-profile.ts (allergies, conditions, medications, anticoagulant: stored, no rule evaluation), apps/dental-api/src/wc-clinical.ts | @kiorex/engines safetyRules (versioned rule sets with approval) for allergy and anticoagulant alerts before procedures and prescriptions (product pins @kiorex/engines 0.13.4) | M | dental-prod (wc-dental) |
| E27 Procurement | D | kiorly-dental apps/dental-api/src/wc-practice.ts (inventory-core reorder list, no purchase order) | @kiorex/engines procurement (+ makerChecker) for consumable purchase orders from the reorder list (product pins @kiorex/engines 0.13.4) | S | dental-prod (wc-dental) |
| E32 Reconciliation and Settlement | D | kiorly-dental apps/dental-api/src/online-payments.ts (same as Radiology) | @kiorex/engines reconcile over Kiorly Pay payout and bank lines (product pins @kiorex/engines 0.13.4) | M | dental-prod (wc-dental) |

## Local re-implementations of shared engine work (R12 ratchet)

Two detectors, both ratcheted in `fitness-baseline.json` (a new finding fails `check.mjs`, a fixed one must be removed):

1. **Same name** (`localDuplicates`): a function defined in product source under the exact name of an exported `@kiorex/engines` function.
2. **Same role** (`localRoleDuplicates`, added this run): code that does a shared engine's job under any name. CSV writer: doubles quotes in a cell and joins cells with a delimiter, in a file that does not use `csvWriter` or `ledgerExport`. XLSX writer: OOXML parts plus zip creation (or a spreadsheet library's write call), in a file that does not use `xlsxWriter`; readers (unzip only) do not count.

| Product | Role | File | Owner |
|---|---|---|---|
| C | csv-writer | `apps/api/src/admin/integration-failure-admin.service.ts` | close-clinic |
| C | csv-writer | `apps/api/src/exports/tenant-export.service.ts` | close-clinic |
| C | csv-writer | `apps/api/src/growth/provider-marketing/statements.logic.ts` | close-clinic |
| C | csv-writer | `apps/api/src/kiorex/commission-collections.service.ts` | close-clinic |
| C | csv-writer | `apps/api/src/kiorex/commission-statement.ts` | close-clinic |
| C | csv-writer | `apps/api/src/onboarding/imports/import-parse.ts` | close-clinic |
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
| P | csv-writer | `apps/api/src/common/csv.ts` | close-pharmacy |
| P | csv-writer | `apps/api/src/modules/insurance/insurance.service.ts` | close-pharmacy |
| P | csv-writer | `apps/api/src/modules/reports/reports.service.ts` | close-pharmacy |
| P | csv-writer | `apps/web/src/features/catalogue-maintenance/maintenance.logic.ts` | close-pharmacy |
| L | csv-writer | `apps/api/src/modules/business/exports.service.ts` | close-lab |
| L | xlsx-writer | `apps/api/src/modules/catalogue/bulk/xlsx.ts` | close-lab |
| R | csv-writer | `apps/api/src/ris.ts` | close-rad-dental |
| D | csv-writer | `apps/dental-api/src/money.ts` | dental-prod |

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

## How adoption is measured

Basis per cell, strongest first: IMPORT_PROVEN (runtime import of an `@kiorex/engines` module, a KVF module or a shared package such as `@kiorly/commerce-kernel`, with the vendored version) > WORKSPACE_MANIFEST (E05) > PATH_SIGNATURE (two or more files) > CONTENT_SIGNATURE (product-local by design). Nurse inherits Clinic (ADR-031); Radiology and Dental are credited through KVF; Dental is its own repository (ADR-107). BUILT cells by basis: IMPORT_PROVEN 149, PATH_SIGNATURE 110, INHERITED_FROM_CLINIC 48, CONTENT_SIGNATURE 21, WORKSPACE_MANIFEST 3.

Closing a REAL_GAP: delete its entry in `curated/adoption-classification.mjs`, regenerate, and add the product to `fitness-baseline.json` `adoption` (R12 ratchet up).

## Audited commits

| Repo | Upstream tip |
|---|---|
| kiorly-clinic | `d7f63581` |
| kiorex-platform | `498b3994` |
| kiorly-pharmacy | `0f110a86` |
| kiorly-lab | `ae35183c` |
| kiorly-radiology | `fda0d0d6` |
| kiorly-dental | `1b2a6061` |
| kiorex-account | `57c0c1f7` |
| kiorex-erx-core | `5a36f7db` |
| kiorex-patient-identity | `104865c8` |
| kiorex-pay-contract | `625c3a8b` |
| kiorly-staff-app | `7abea513` |
| kiorex-contracts | `203b0658` |
| workspace-root | `4bc8658d` |
