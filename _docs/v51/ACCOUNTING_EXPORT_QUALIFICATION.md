# Accounting export qualification (V5.1 Parts 11, 12, 13, 84), 12 Dec 2026

## What exists now
| Capability | Where | Label |
|---|---|---|
| Uniform ledger rows, configurable VAT lines, formula-safe CSV | `ledger-export.ts` (S18) | PREEXISTING, FIXTURE_TESTED |
| One package: CSV, Excel, versioned JSON, PDF specification, from the same rows | `accounting-package.ts` | BUILT, FIXTURE_TESTED |
| Metadata: organisation, branch, period, currency, generated at/by, report version, timezone, source document numbers | package `meta` | FIXTURE_TESTED |
| Completeness: documents, lines, problems, unknown VAT categories, credit notes without originals, missing document numbers, `complete` flag | package `completeness` | FIXTURE_TESTED |
| Export audit entry (who, role, when, formats, content hash, row count) | package `audit` | FIXTURE_TESTED (entry produced; **storing** it is the product's job, not wired) |
| Export role gate (Org admin, Accountant, Finance manager, Owner only) | `EXPORT_ROLES` | FIXTURE_TESTED |
| Mixed currency refused; other organisations' documents never included | `buildAccountingPackage` | FIXTURE_TESTED |
| Accountant role: finance permissions only, no clinical access, no tax submission | `accountantMayDo` | FIXTURE_TESTED |
| External fiscal reference recording with validation (role, org, secret-free, no duplicates, no future date) | `validateExternalReference` | FIXTURE_TESTED (engine; **no product screen or table yet**) |
| Effective-dated tax configuration, approver differs from author, historical rate lookup | `validateTaxConfigChange`, `rateOn` | FIXTURE_TESTED (engine; the product must store versions) |
| Every export is labelled `ACCOUNTING_EXPORT_ONLY_NOT_A_TAX_SUBMISSION`; nothing triggers a submission | package `meta.kind` | FIXTURE_TESTED |

## Honest limits
- Wiring into Clinic, Pharmacy, Dental, Radiology, Lab screens and APIs is **NOT_DONE** in this change: no product repository was changed (live Clinic pilot protection, and each product has its own owner session). The engine ships in the next `@kiorex/engines` release; products adopt it through their existing export endpoints.
- The PDF is a document specification; rendering needs the product's Arabic font (`renderPdf`). Not rendered in this change.
- Excel output was checked to be a valid ZIP container by signature only, not opened in a spreadsheet program.
- Tax calculations and VAT rounding were not changed. Legal tax treatment per service is for the provider's adviser; AI does not decide it.
- "Supported accounting import formats" for third-party packages are NOT_DONE (no format was specified or verified).

## Acceptance (Part 232)
Provider accounting capabilities remain operational: yes (nothing removed). Internal commercial invoices remain: yes (untouched). Exports remain and gained a package form: yes. External reference recording: engine only. No fiscal submission adapter is executable: verified by fitness scan. No misleading fiscal status: verified for the engine and for copy under `_marketing`.
