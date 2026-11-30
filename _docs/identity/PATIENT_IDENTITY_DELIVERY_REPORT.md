# Patient identity and onboarding: delivery report (30 Nov 2026, first iteration)

Only what was built and tested is reported. Nothing has been merged, pushed or deployed. The audit is in `PATIENT_IDENTITY_GAP_ASSESSMENT.md`, and the decision is ADR-097 (Proposed).

## 1. What was built

| Repo / worktree | Branch, commit | What |
|---|---|---|
| `kiorex-patient-identity` (new, local only) | `main` `851b111`, 0.1.1 | **Pure engine:**<br>• Names: Arabic normalisation (alef forms, tashkeel, ta marbuta, compound عبد), transliteration keys and cross-script skeletons.<br>• EG adapter: National ID format decode (century, date, governorate, sex; check digit NOT verified), mobile numbers, passport, governorates.<br>• SA/AE scaffolds.<br>• Explainable matcher with FHIR `$match` output.<br>• Blind index and masking.<br>• Completeness levels L1 to L4 per vertical and workflow (emergency never blocks; pharmacy OTC needs no patient).<br>• Deterministic speech, ID-OCR and insurance-card text to draft. It never invents a value, and age is never turned into a date of birth.<br>• `kxhp1` / `kxrg1` tokens: HMAC or ES256, key ring, replay and scope checks.<br>• Import mapping and dry-run planner (never updates clinical data).<br>• Minimal-PII event builders with `assertNoPii`.<br>• Relationships, roles and delegated scopes. |
| Clinic `kiorex-v2-wid-clinic` | `feat/patient-identity` `079ba3d0` | **Intake:** Kiorex intake safety fix and the same rule in the Kiorex import. `sharedPhoneConfirmed` for a different person on a household phone.<br>**National ID:** guard returning `NATIONAL_ID_INVALID`, DOB mismatch and sex mismatch codes.<br>**Identity APIs:** match endpoint, completeness, voice/OCR/insurance drafts (mock text provider).<br>**Self-registration:** branch and session registration links with QR, public page `/register/:token` (Arabic default, anti-enumeration, idempotent, throttled) and a reception inbox with accept (create or link, never merge) and reject.<br>**Flags and data:** four flags, additive migration.<br>**Web:** register-wizard match panel, NID decode and "fill from text". |
| Pharmacy `kiorex-v2-wid-pharmacy` | `feat/patient-identity` `9c8586e` | Match endpoint `POST /customers/identity/match`. Safe reuse in paper Rx and Kiorex orders. `NATIONAL_ID_INVALID`. "Possible existing customers" panel. |
| Lab `kiorex-v2-wid-lab` | `feat/patient-identity` `ef46cc6` | Match endpoint. One safe `upsert` path for walk-in, eRx and referral (the old phone + DOB attach is removed). National ID validation. Panel in the new-patient dialog. Name index migration. |
| Radiology `kiorex-v2-wid-radiology` | `feat/patient-identity` `917e7fc` | Match endpoint and safe booking intake. National ID stored as a blind index plus last 4. Database triggers: an exam's patient must equal its booking's, a booking's patient freezes once an exam exists, and a study can never move to another exam. A study UID already owned by another exam is refused. |
| Platform `kiorex-v2-wid-platform` | `feat/health-passport` `f28024c` | **Kiorex Digital Health Passport:**<br>• Dynamic QR (120 s, single use, no demographics), issued for self or a dependant (guardian check).<br>• Patient approval and per-provider grants with only the granted fields; NID last 4 only by default.<br>• Per-provider pseudonymous `kiorexPatientRef`.<br>• Revoke, revoke-all and back-channel logout revocation.<br>• Signed partner redeem and poll routes, flag `kiorex.health_passport`.<br>• Web and Expo screens EN/AR. |

## 2. Test evidence (actual runs, 30 Nov 2026, synthetic data, private databases)

| Suite | Result |
|---|---|
| Engine (vitest) | 227 / 227 |
| Engine bench (50,000 records, 5,978 queries) | **Matching:** false merges 0. Recall 0.962, precision 0.986. Twins wrongly suggested 36/478, household members 16/500.<br>**Latency:** p50 0.06 ms, p95 0.13 ms. |
| Clinic API unit | 1,686 tests: 1,683 pass, 2 skipped, 1 fail. The failure is the environment-only CL-02 test, which needs `DATABASE_URL`. It passed in the agent's run with the env set. |
| Clinic new integration (`patient-identity.integration.test.ts`) | 27 / 27 |
| Clinic full API integration | 735 tests: 721 pass, 1 fail, 12 cancelled, 1 skipped. The failure and cancellations are not caused by this change: the demo seed foreign-key failure is fixed on `main` but not on `kiorex`, and the pool size issue passes with pool 10. |
| Clinic web unit | 249 / 249. Typecheck clean. |
| Pharmacy | API unit 344 / 344, e2e 315 / 315, web 108 / 108 |
| Lab | API unit 417 / 417, e2e 376 / 377 (the failing `integration-contract-1180` also fails on base; the worktree has no Kiorex URL), web 138 / 138 |
| Radiology | 157 / 157 |
| Platform | Passport unit 15 / 15, passport integration 22 / 22, web 454 / 454, mobile 351 / 351 (1 skipped), API unit 2,129 pass with 1 fail (`url-policy`, not re-run on clean main) |

**Not verified:**
- The Clinic and Pharmacy/Lab web screens have not been exercised in a browser (no Playwright).
- No load test of the HTTP endpoints; only the in-memory matcher was benchmarked.
- No OCR or speech accuracy numbers, because no engine is wired.

## 3. Capability matrix

Key: **P** = Production-ready and verified · **X** = Implemented but requires external configuration · **V** = Implemented but requires additional verification · **B** = Blocked · **–** = Not built yet · **n/a** = Not applicable. Nothing is marked P while it is unmerged, undeployed and not browser-tested.

| Capability | Clinic | Pharmacy | Lab | Radiology | Kiorex |
|---|---|---|---|---|---|
| Shared engine adopted | V | V | V | V | V |
| Safe intake on a shared phone | V | V | V | V | n/a |
| Returning-patient match API (explainable, masked) | V | V | V | V | n/a |
| Live duplicate panel in registration form | V | V | V | – (no form in web) | n/a |
| Egyptian NID format check | V | V | V | V | – |
| Completeness levels / provisional | V | V (OTC no patient) | V | V | n/a |
| Voice text → draft | X (STT mock) | – | – | – | – |
| ID OCR text → draft | X (OCR mock) | – | – | – | – |
| Insurance card text → draft | X (OCR mock; eligibility B) | – | – | – | – |
| QR self-registration + reception review | X (key secret) | – | – | – | n/a |
| Digital Health Passport issue/approve/revoke | n/a | n/a | n/a | n/a | X (key secret) |
| Passport scan + redeem on provider side | – | – | – | B (no partner credential kind) | V (route side) |
| Radiology study/patient association guard | n/a | n/a | n/a | V | n/a |
| Duplicate review queue with scoring | V (phone clusters; scoring via match) | V (existing merge) | – (phone/DOB grouping) | – | n/a |
| Bulk migration planner | V (existing importer; engine planner not wired) | – | – | – | n/a |
| Identity events (minimal PII) | X (audit only; contracts release) | – | – | – | V (outbox) |
| Relationships / dependants | V (existing family links) | – (no collector concept) | – | – | V (dependants, guardian check) |
| Kiosk, WhatsApp links, offline drafts, analytics | – | – | – | – | – |
| Saudi / UAE adapters | scaffold | scaffold | scaffold | scaffold | scaffold |

## 4. Egypt Phase 0 readiness

**Not ready to launch these features.** Engineering items left are LG-PID-07 (contracts), LG-PID-08 (provider-side Passport scan), browser tests, and the merge through each product's release path. Human items left are LG-PID-01 (ADR), LG-PID-02 (repo), LG-PID-03 (secrets), LG-PID-04 (counsel) and LG-PID-05/06 (OCR and speech engines).

The intake safety fix is the most valuable piece. It is small and can ship ahead of the rest.

## 5. Costs

There are no new paid dependencies. Self-hosted OCR and speech will need CPU, or GPU for Whisper, on Huawei Egypt; to be sized after the benchmark. Messaging stays on mock adapters.
