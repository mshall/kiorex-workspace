# ADR-082: Result lifecycle completion (entered in error, analytical measurement range, method and equipment on reference intervals)

**Status: Implemented in kiorly-lab on 30 Nov 2026 (not deployed).** Backlog L-P0-8. Touches the analysis-qc safety path; nothing there is flag-gated and no control was weakened.

## Decision
1. **ENTERED_IN_ERROR** (`ResultStatus`): the result should never have been recorded for this patient or specimen. Authorised signatory only, closed code (`WRONG_PATIENT`, `WRONG_SPECIMEN`, `WRONG_TEST`, `DEVICE_ERROR`, `OTHER`) and a 10 to 300 character note. The note stays on the row; the audit meta carries the code only. The row is kept (value included) but is no longer current: `INACTIVE_RESULT_STATUSES` (`common/result-status.ts`) replaces the scattered `CORRECTED/REJECTED` lists (order status, readiness, analytics, exports, simulator, entry uniqueness), so the item can be entered again and the report never contains it. A RELEASED result can be marked only after the report version that carried it was revoked (ADR-066), so a released report cannot stay valid while its result is "in error". Correction (CORRECTED) remains the path for a wrong value on the right patient.
2. **Analytical measurement range** (`AnalyticalRange`, versioned, effective-dated, per analyte and optionally per instrument; an instrument range wins). The **measured** value, before any dilution factor, is checked at entry; outside the range the result gets `amrFlag` (`BELOW_AMR` / `ABOVE_AMR`) and technical validation, medical validation and auto-verification refuse it (`OUTSIDE_MEASURING_RANGE`). The way forward is the existing rerun with a dilution factor, whose raw value is then checked again. Not built: reporting `>limit` / `<limit` as a qualified value (needs a result model change and pathologist sign-off, NH-LB-005/027).
3. **Method and equipment on reference intervals**: `ReferenceInterval.instrumentId` and `method`. An interval of the instrument that produced the result wins; an interval of another instrument never applies; intervals without an instrument still apply to all. The unique index now includes `instrumentId` (named `ReferenceInterval_interval_uq`); it is strictly more permissive, so no existing row can violate it (expand step; the old index is dropped in the same migration). Existing intervals are untouched.

## Defaults applied (LAB_FOUNDER_DECISIONS)
No analytical range exists until a lab enters one (no check, no change in behaviour); no interval is instrument-specific until a lab creates one. No clinical default is invented.

## Evidence
`test/result-lifecycle.e2e.test.ts` (4 tests), `common/interval-instrument.node.test.ts` (3).
