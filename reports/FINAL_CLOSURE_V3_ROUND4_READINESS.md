# Final Engineering Closure v3.0 — Round 4 Readiness Report

**Date:** 8 December 2026 (Asia/Dubai)  
**Programme:** Final Engineering Closure v3.0 — Independent Audit Round 4 Remediation  
**Evidence labels:** BUILT / FIXTURE_TESTED / LOCAL_E2E_TESTED / DEPLOYED / UNVERIFIED as marked.

## 1. Exact SHAs (source commits)

| Product / repo | Branch | SHA | Notes |
|---|---|---|---|
| kiorex-platform (PR #14 head) | `fix/closure-v3-patientref-finops` | `f2946423` | patientRef, recipientBind, revoke-jti, FinOps settle/release, engines 0.16.2 |
| clinics-management | `main` (+ `kiorex` cherry-pick `75fc2b36`) | `e371a16d` | recipientBind mint, revoke propagate, phoneVerified:false, engines 0.16.2 — `[skip ci]` (no AWS deploy) |
| kiorly-dental | `main` | `3676f70` | DomainError duck-type (CI INTERNAL fix), effectiveFlags, phoneVerified strict |
| kiorly-radiology | `main` | `0203ee9` | phoneVerified strict |
| kiorly-pharmacy | `main` | `0471d64` | phoneVerified strict + REJECTION_CODE_REQUIRED order |
| kiorly-lab | `main` | `c37db2d` | Orders←Registry DI, phoneVerified strict, OpenAPI drift |
| kiorex-workspace | `main` | `742a2aa` | xp helpers (S12 credentials, KIORLY_ADMIN), recipientBind engines, dental in xp REPOS |

**Distinction:** source commit ≠ CI-tested commit until required checks complete; deployed artifact ≠ enabled functionality. Acquisition, live messaging, real payments, regulated clinical flags remain **OFF**.

## 2. CI results (as of report draft)

| Product | Result | Evidence |
|---|---|---|
| Platform PR #14 | Required checks in progress / prior green except hung integration; empty-commit retrigger `47949821939` | Do **not** merge until `api` SUCCESS |
| Clinic | Pushed `[skip ci]` — intentionally no AWS deploy | Founder gate for live deploy |
| Dental | **SUCCESS** (`47944528134`) + Deploy kx-test | DomainError mapping fixed |
| Radiology | **SUCCESS** + Deploy kx-test | |
| Pharmacy | **SUCCESS** (`47949129848`) + Deploy kx-test | Insurance code-order fix |
| Lab | **SUCCESS** (`47946977271`) | OpenAPI semantic refresh |
| Passport / Platform tip (prior) | Previously green on main | Landing redesign DEPLOYED earlier |

## 3. Cross-product regression (xp)

### Prior failing run (`xp-2026-12-07T15-28-00-796Z`)
193 recorded / 171 passed / **5 failed** / 17 skipped — failures included xp-05, xp-11, xp-24, xp-28.

### Round 4 critical re-run (LOCAL_E2E_TESTED)
**Artefact:** `.e2e/xp-runs/critical-20261208T000104Z/`

| Suite | Result | Notes |
|---|---|---|
| xp-05 radiology | **13/13 passed** | KIORLY_ADMIN flags + `ensureVerifiedRadCredentials` (S12 four-eyes) — no weakening of credential verify |
| xp-11 radiology-pacs | **4/4 passed** | Same credential + admin flag path |
| xp-24 pay rad/dental | **4/4 passed** | Callbacks posted; deposits/refunds once |
| xp-28 pay-ledger (isolated after xp-24 only) | 2 fail / 2 pass | Failures are **volume thresholds** (≥15 payments / event counts) when pay suite not fully preceding; Gate D balance + product mirror checks that ran against xp-24 data: ledger balanced; no double-capture evidence in that subset |

**Payment integrity conclusion:** xp-24 alone shows no double charge / incorrect refund path. xp-28 “product PSP 0 ≠ Pay” in the long pay-chain run (`pay-20261208T000149Z`) tracked **signed callback timeouts** (payfwd delivery), not duplicate captures. Treat full xp-28 as **CONDITIONAL** until a continuous xp-20→28 run drains the product-event outbox.

**Test count difference:** critical run = 25 tests (4 files) vs original 193 — intentional subset for Round 4 failure triage. Full original scope still required for release evidence; long `xp-run` was interrupted by Passport/process drops mid-suite — bootstrap+registration/eRx/lab subsets passed when Passport stayed up (`20261208T000004Z`).

## 4. Identity binding + revocation (BUILT + FIXTURE_TESTED)

- Opaque `patientRef` + `recipientBind` (sha256 of `acq-recipient:orgRef:phone`) on claim; redeem refuses `RECIPIENT_MISMATCH` / `RECIPIENT_PHONE_REQUIRED`.
- `clinicalAccessGranted: false` always on redeem.
- Platform `POST /patient-acquisition/revoke-jti` (partner secret); Clinic cancel/decline best-effort propagates.
- Unit: platform patient-acquisition + FinOps reserve/settle/compensate (14 tests).

## 5. Vertical acquisition runtime (BUILT)

- Dental: `effectiveFlags` / flag_state (no hard-coded `isEnabled: () => false`); `phoneVerified: false` on desk create; `contactVerified === true` only.
- Pharmacy/Lab: Optional DI resolves adapter (Lab OrdersModule imports RegistryModule); same phoneVerified strictness.
- Radiology/Nurse (Clinic edition): same pattern; Nurse uses Clinic patient path.
- Synthetic MessagingHub: existing fixture-dispatch journey tests (no live invite).

## 6. AI FinOps reservation lifecycle (BUILT + FIXTURE_TESTED)

- Reserve floor under cap; multi-dim compensate on later failure; settle = actual−held (no double-count); release on abandon; dim caps hard vs market soft breaker; idempotent release floor.

## 7. Residual risks / external blockers

| Item | Status |
|---|---|
| Platform PR #14 merge | Blocked on green `api` check (no bypass) |
| Full xp-run (193-scope) continuous | UNVERIFIED this session — Passport drops + agent process kills interrupted long runs |
| xp-28 after full pay chain | CONDITIONAL — callback drain flake in long run |
| Enablement of acquisition / messaging / real Pay | **NO-GO** until explicit founder authorization |
| Egypt data residency PDPC | External legal gate unchanged |
| Dr Ahmed Shall AWS data | Clinic push used `[skip ci]` — no seed/deploy mutation |

## 8. Per-product decisions

| Product | Decision | Rationale |
|---|---|---|
| Platform | **CONDITIONAL GO** | PR #14 ready pending green `api`; FinOps+binding BUILT |
| Clinic | **CONDITIONAL GO** | Binding/revoke on main+kiorex; no live deploy this round |
| Dental | **GO** (kx-test CI) | CI green; DomainError fix |
| Radiology | **GO** (kx-test CI) | CI green; xp-05/11 pass |
| Pharmacy | **GO** (kx-test CI) | CI green after insurance fix |
| Lab | **GO** (kx-test CI) | CI green |
| Cross-product release | **CONDITIONAL GO** | Critical regressions fixed; full continuous xp + xp-28 drain still required |
| Production enablement | **NO-GO** | Flags/messaging/Pay/regulated OFF |

## 9. Fixed findings (Round 4)

1. Radiology signing `CREDENTIAL_NOT_VERIFIED` → synthetic four-eyes credential register.  
2. Launch-locked flags FORBIDDEN for STAFF → `radKiorlyAdmin`.  
3. Dental CI INTERNAL remapping → DomainError duck-type across nested KVF.  
4. FinOps double-count → settle/release lifecycle.  
5. Desk phone ≠ verified → `phoneVerified: false` / `=== true`.  
6. Dental hard-coded flag → canonical `effectiveFlags`.  
7. Lab acquisition DI → RegistryModule import.  
8. Pharmacy REJECTION_CODE vs BAD_TRANSITION order.

---
*Flags stay OFF. No production PHI mutation. No speculative feature expansion.*
