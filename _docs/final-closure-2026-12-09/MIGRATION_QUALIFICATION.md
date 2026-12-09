# Customer migration and switching qualification (V4.2 FINAL) — 9 Dec 2026

**Decision: NO-GO for real customer data. PARTIAL.** The platform engine proves its pipeline against a SIMULATED target (`IMPORT_TARGET_MODE=mock`); no migration has reached a deployed product.

## Engines that exist
| Path | Covers | Safety |
|---|---|---|
| Platform `onboarding-import` (ops) | patients, appointments, visits, billing, documents; CSV, XLSX, SQL dump; AR/EN header mapping | quarantine and scan, resolution queue, duplicate review, dry run, two-person approval, resumable idempotent commit, rollback, staging purge |
| Clinic ON-05 wizard | patients, appointments, price list, staff; CSV/XLSX; AR/EN templates | validate, dedupe, commit, undo, report |
| Pharmacy `admin/import` | drugs, opening stock **with lot and expiry**, customers, suppliers; CSV | dry run, nothing applied when any row errors; **no rollback** |
| Lab catalogue import | catalogue | see product |

## Added in this pass (platform + ops console)
- Error list download (CSV, AR/EN headers, formula-injection safe, ids and codes only).
- Assurance report: per entity source rows, planned, excluded, committed, plan match; billing control totals in minor units; file hashes; decisions; two-person evidence; `SIMULATED_TARGET` label. Works after staging purge.
- Tests: reconciliation after commit and purge, no phone or national id in either report, ops-only, 404; unit tests for CSV injection and "never invent a source count"; ops UI download test.

## Requirement status
| Requirement | Status |
|---|---|
| CSV and XLSX, Arabic/English mapping, validation, dry run, duplicate review | IMPLEMENTED_UNVERIFIED |
| Error reports, assurance report | IMPLEMENTED_UNVERIFIED (platform engine only) |
| Safe rollback | PARTIAL (platform and Clinic yes; Pharmacy import no) |
| Historical identifiers | PARTIAL: source key to target id kept in the commit ledger (removed by rollback); legacy file numbers are not searchable in the product after migration |
| Inventory batches | PARTIAL: Pharmacy only, outside the platform engine |
| Opening balances | PARTIAL: only as imported billing rows with control totals; no opening-balance ledger entry |
| Insurance records | MISSING in every import path |
| Isolated demo environments | PARTIAL: Clinic sample data and Pharmacy demo markers; no provisioned isolated demo tenant per prospect |
| Real target adapter proven | EXTERNALLY_BLOCKED / UNVERIFIED: needs a private-stack run with `IMPORT_TARGET_MODE=kiorly` |

## Next
1. Private-stack run of platform engine into Clinic (`kiorly` mode), then compare the assurance report with Clinic counts.
2. Insurance membership and opening-balance entities in Clinic import, then in the platform mapper.
3. Pharmacy import rollback.
4. Searchable legacy identifiers.
