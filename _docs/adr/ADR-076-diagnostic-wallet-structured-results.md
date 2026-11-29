

**Status: Proposed (30 Nov 2026), built behind default-off flags; not deployed, not clinically or legally validated.**

## Context

Contracts 1.17.0 adds `LabStructuredResultsShared` (the only lab event with values) and `LabReportRevoked`. Rows L-80, L-81 of LAB_GAP_ANALYSIS.

## Decision

Structured results live in the patient's vault as `SharedRecord` kind `LAB_STRUCTURED`, AES-GCM encrypted, stored only when `kiorex.diagnostic_wallet` is effective AND consent evidence exists (explicit LAB_RESULTS grant, or the patient's own booking of that order); otherwise nothing is stored. Each result keeps the original value, unit, interval, method, performing lab, provenance and verify status; a UCUM unit-family table adds a derived normalised copy that never overwrites the original. Mass and molar concentration are different families on purpose (no analyte-specific guess). Trends join results only when method AND unit family match; anything else is listed separately with a closed reason code. A revocation always applies (even with the flag off): the record becomes WITHDRAWN, values are dropped, provenance kept, the patient is notified without values, and a replay of the revoked version cannot restore it. Patient uploads are always UNVERIFIED; OCR stays behind `kiorex.wallet_ocr` (AI gateway, off) and is never proof. Family: dependants through the existing guardian link; caregivers through an expiring, revocable, read-only grant. Secure share: random token stored hashed, expiry 1-168 h, revoke, throttled uniform 404, no patient name. PDF export EN/AR via the existing bilingual builder.

## Alternatives

Store values in plain tables (rejected: PHI at rest, no consent coupling); trend across mg/dL and mmol/L with a molar-mass table (rejected until pathologist sign-off, NH-LB-005/027).

## Consequences

Receipts redact values. The unit table is a data-model aid, not clinical validation. Lab-side release rules stay in Kiorly Lab.
