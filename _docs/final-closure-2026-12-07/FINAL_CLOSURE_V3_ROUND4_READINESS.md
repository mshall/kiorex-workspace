# Final Engineering Closure v3.0 — Round 4 Readiness Report

**Date:** 8 December 2026 (Asia/Dubai)  
**Programme:** Final Engineering Closure v3.0 — Independent Audit Round 4 Remediation  
**Evidence labels:** BUILT / FIXTURE_TESTED / LOCAL_E2E_TESTED / DEPLOYED / UNVERIFIED as marked.

## 1. Exact SHAs (source commits)

| Product / repo | Branch | SHA | Notes |
|---|---|---|---|
| kiorex-platform | `main` (merged PR #14) | `5fa27453` | patientRef, recipientBind, revoke-jti, FinOps settle/release, OpenAPI, intake PG retry, CI hang bounds — **MERGED** |
| clinics-management | `main` (+ `kiorex` cherry-pick `75fc2b36`) | `e371a16d` | recipientBind mint, revoke propagate, phoneVerified:false, engines 0.16.2 — `[skip ci]` (no AWS deploy) |
| kiorly-dental | `main` | `3676f70` | DomainError duck-type (CI INTERNAL fix), effectiveFlags, phoneVerified strict |
| kiorly-radiology | `main` | `0203ee9` | phoneVerified strict |
| kiorly-pharmacy | `main` | `0471d64` | phoneVerified strict + REJECTION_CODE_REQUIRED order |
| kiorly-lab | `main` | `c37db2d` | Orders←Registry DI, phoneVerified strict, OpenAPI drift |
| kiorex-workspace | `main` | `b41c7db` | Round 4 close-out; xp 222/222; PR #14 merge recorded |

**Distinction:** source commit ≠ CI-tested commit until required checks complete; deployed artifact ≠ enabled functionality. Acquisition, live messaging, real payments, regulated clinical flags remain **OFF**.

## 2. CI results (as of report update)

| Product | Result | Evidence |
|---|---|---|
| Platform PR #14 | **MERGED** `5fa27453` — required checks SUCCESS on tip `e4ac15a2` (run `48000084240`, api 42m27s) | No bypass; OpenAPI + Health Passport assertion + hang bounds included |
| Clinic | Pushed `[skip ci]` — intentionally no AWS deploy | Founder gate for live deploy |
| Dental | **SUCCESS** (`47944528134`) + Deploy kx-test | DomainError mapping fixed |
| Radiology | **SUCCESS** + Deploy kx-test | |
| Pharmacy | **SUCCESS** (`47949129848`) + Deploy kx-test | Insurance code-order fix |
| Lab | **SUCCESS** (`47946977271`) | OpenAPI semantic refresh |
| Passport / Platform tip (prior) | Previously green on main | Landing redesign DEPLOYED earlier |

## 3. Cross-product regression (xp)

### Prior failing run (`xp-2026-12-07T15-28-00-796Z`)
193 recorded / 171 passed / **5 failed** / 17 skipped — failures included xp-05, xp-11, xp-24, xp-28.

### Round 4 continuous re-run (LOCAL_E2E_TESTED) — **complete original scope**
**Artefact:** `.e2e/xp-runs/20261208T014301Z/` (`runId` `xp-2026-12-08T01-46-49-463Z`)  
**Pins:** Clinic `75fc2b36`, Platform PR tip `005cd628`, Pharmacy `0471d64`, Lab `c37db2d`, Radiology `0203ee9`, Dental `3676f70`, Account `a5c72c2`.  
**Result:** **222 passed / 0 failed / 0 skipped** (exit 0). Flows F1–F6 all LOCAL_E2E_TESTED.

| Suite | Result | Notes |
|---|---|---|
| xp-05 radiology | **13/13** | S12 four-eyes credentials + KIORLY_ADMIN — no verify weaken |
| xp-11 radiology-pacs | **4/4** | Same |
| xp-24 pay rad/dental | **4/4** | Deposits/refunds once via signed callbacks |
| xp-28 pay-ledger | **4/4** | Passed in continuous pay chain (volume + Gate D) |
| Phase-1 vitest | **191/191** | Full xp suite on private stack |
| Phase-2 security | included in **222** total | XP_PROD stack |

**Payment integrity conclusion:** Continuous pay flow (xp-20→28) green; no double-charge / incorrect refund evidence. Ledger suite passes with preceding pay volume.

**Test count difference vs 193:** continuous report totals **222** = phase-1 **191** xp tests + phase-2 security suite (~31) under the same `xp-run.sh`. Prior 193-count run used a slightly different file set / skip profile; this run has **zero skips** and is the release evidence baseline.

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
| Platform PR #14 merge | **DONE** — merged `5fa27453` |
| Full continuous xp | **LOCAL_E2E_TESTED** — `20261208T014301Z` 222/222 |
| Enablement of acquisition / messaging / real Pay | **NO-GO** until explicit founder authorization |
| Egypt data residency PDPC | External legal gate unchanged |
| Dr Ahmed Shall AWS data | Clinic tip Deployed without wipe; seed remains incremental; uploads RETAIN |

## 8. Per-product decisions

| Product | Decision | Rationale |
|---|---|---|
| Platform | **GO** (kx-test DEPLOYED) | Tip `91dcac97` (ops TS + i18n); prior `24dfcda8` Deploy `48060206934`; api.test.kiorex.com ready; flags OFF |
| Clinic | **GO** (AWS DEPLOYING) | Tip `960a7937` Deploy `48065139080`; Solo matrix + int-test align; live ready still prior image until Deploy succeeds; flags OFF |
| Dental | **GO** (kx-test DEPLOYED) | Tip `2137cd2` KVF lock restore; smoke `/app/` 200 |
| Radiology | **GO** (kx-test CI) | CI green; xp-05/11 pass |
| Pharmacy | **GO** (kx-test CI) | CI green after insurance fix |
| Lab | **GO** (kx-test CI) | CI green |
| Cross-product release | **GO** (engineering) | Continuous xp 222/222 on pinned Round 4 SHAs |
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
