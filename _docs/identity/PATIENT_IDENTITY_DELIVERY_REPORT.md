# Patient identity and onboarding: delivery report (30 Nov 2026, iteration 2: merged, Phase 1 built)

Only what was built and tested is reported. Nothing has been merged, pushed or deployed. The audit is in `PATIENT_IDENTITY_GAP_ASSESSMENT.md`, and the decision is ADR-097 (Accepted).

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


---
## Update, iteration 2 (30 Nov 2026, later)

**Merged and pushed, all `[skip ci]`, nothing deployed:** Clinic `kiorex` and `main` `80c9e86e`; Pharmacy `main` `306b050`; Lab `main` `9088cf6`; Radiology `main` `c9d408c`; Platform `main` (passport `9aaf3a0` included); Contracts `main` 1.21.0 `d5ced6e` (tag `v1.21.0`, not published); engine repo https://github.com/mshall/kiorex-patient-identity (PUBLIC, CI green) at 0.1.2.

### Built since iteration 1
| Area | Where | What |
|---|---|---|
| Passport scan, provider side | Clinic, Pharmacy, Lab, Radiology | Mock|real adapter, redeem, approval poll, confirm (create or link, never automatic), reference stored in its own column (not the existing external id). Platform accepts RADIOLOGY and Clinic partner auth; a missing `HEALTH_PASSPORT_KEYS` answers 503 instead of stopping boot. |
| Kiosk | Clinic | Branch kiosk sessions, new patient, check-in and appointment lookup with two agreeing identifiers, passport scan, queue number, 60 s idle reset, never shows names or candidate counts. |
| Offline drafts | Clinic web | AES-GCM encrypted drafts (24 h), idempotent sync, a possible match becomes "needs review", never auto-merged. |
| Emergency registration | Clinic | Never blocks care; reconciliation list; link to a full record by staff. |
| Invites (WhatsApp/SMS/email) | Clinic | Link only, no PHI in the message (checked three times), fallback chain, 2 reminders, tracking. Mock adapters. |
| Analytics | Clinic | Aggregate-only endpoint and page; metric definitions in `Docs/PATIENT_ONBOARDING_METRICS.md`. |
| Import upgrade | Clinic | AR/EN column mapping, engine dry run, review list for possible matches, chunked idempotent commit, rollback only for patients without clinical data. |
| Guardians / caregivers | Clinic | Roles, scopes with expiry and revoke, booked-by recorded; shared phone never merges. |
| Collector at dispensing | Pharmacy | Collector or delivery recipient recorded; controlled medicine needs the collector's ID. |
| Scored duplicates | Lab | Registry duplicates ranked by the engine, with reasons and no values. |
| Radiology Patients tab | Radiology | Lookup, register, passport scan; study-to-patient guards. |
| Contracts 1.21.0 | contracts | 15 identity events, 9 flags. RADIOLOGY partner kind deliberately not added. |
| Safe boot | Clinic, platform | A missing signing key disables the feature instead of stopping the service. |
| OCR and speech evaluation | `kiorex-identity-ml-eval` (local repo) | See below. |

### OCR and speech evaluation (synthetic data only; read `kiorex-identity-ml-eval/RESULTS.md` before quoting any number)
- **Datasets:** 340 synthetic ID images, 120 insurance cards, 84 text-to-speech utterances (one Arabic voice, Modern Standard Arabic, so "Egyptian" is Egyptian wording read by that voice). Real cards and real speakers are not represented, so these numbers are an indication, not a launch claim.
- **ID OCR:** PaddleOCR (Apache-2.0, 13 MB models, CPU) national id exact 87% front / 89% back; name 64%; address 33%; 25% of images contain at least one confidently wrong field (mostly name or address). Tesseract cannot read the Eastern-Arabic digits (0%). EasyOCR was slower and larger with lower accuracy (60-image subset). **Verdict: not good enough for unattended use; fine as a human-confirmed draft, with the national id validated structurally by the engine.**
- **Speech (faster-whisper small, MIT):** phone 86%, age 82%, locality 44%, name 34.5%; 50% of utterances have at least one confidently wrong field. Names inside Arabic sentences are poor. Two openly available Egyptian fine-tunes produced identical transcripts on this synthetic audio, so no gain could be shown (and none claimed for real speakers).
- **Selection:** ID and insurance OCR: PaddleOCR mobile detector + Arabic mobile recogniser (server detector as a bigger-instance option). Speech: faster-whisper small, medium as a config switch. One CPU-only 4 vCPU / 6 GB replica is enough; no GPU.
- **Sidecar and adapter:** built and tested (8/8, no egress, nothing written to disk, logs hold no digits or Arabic text). Not yet connected to the Clinic: the Clinic's text-provider seam carries no image or audio payload, and the upload endpoints (size limits, content sniffing, malware scan) are not built.
- **Engine finding fixed:** back-side expiry date was 0% because the recogniser drops "/" in dates; engine 0.1.2 reads a compact labelled 8-digit date only when exactly one reading is a real date.

### Test evidence (iteration 2; agents' runs unless marked "re-run")
| Suite | Result |
|---|---|
| Engine | 231 / 231 (re-run), CI green on GitHub, bench: 0 false merges |
| Clinic merged tree | integration (identity + onboarding) 91 / 91 (re-run), web unit 275 / 275 (re-run), API unit 1,773 pass, 2 skipped, 1 fail (`cl02-rx-safety` needs a seeded database; re-run), typecheck clean, lint 0 errors (re-run), flags drift test against contracts 1.21.0 passes (re-run) |
| Clinic phase 1A (agent) | Playwright 30 / 30 (kiosk, passport, offline, emergency) |
| Clinic phase 1B (agent) | Playwright 7 of 8, one self-skipped (no appointment in seed), first-login timeouts under machine load |
| Pharmacy | unit 360, e2e 328, web 112, Playwright axe 5 |
| Lab | unit 434, e2e 384 of 385 (the same facility-delivery test also fails on base), web 142, Playwright axe 6 |
| Radiology | 201 / 201, one-off axe run clean |
| Platform | passport integration 26 / 26, related integration 126 / 126, unit 2,130 pass + 1 pre-existing `url-policy` failure |
| Contracts | 505 / 505 |

### Capability matrix, updated
Key as before. Nothing is "Production-ready and verified": nothing is deployed, the real Kiorex passport client was never run against a live Kiorex, the new screens have had browser checks only on private stacks, and Arabic copy and consent text need human review.

| Capability | Clinic | Pharmacy | Lab | Radiology | Kiorex |
|---|---|---|---|---|---|
| Shared engine, safe intake, match API | V | V | V | V | n/a |
| Match panel in forms | V | V | V | V (new tab) | n/a |
| NID format check (not government verified) | V | V | V | V | n/a |
| Registration QR + reception review | X (secret now in bag; needs deploy) | n/a | n/a | n/a | n/a |
| Passport issue / approve / revoke | n/a | n/a | n/a | n/a | X (secret in bag; needs deploy) |
| Passport scan, provider side | V (mock) | V (mock) | V (mock) | V (mock) | V (routes) |
| Kiosk | V | n/a | n/a | n/a | n/a |
| WhatsApp / SMS / email invites | X (real providers: PG-16) | n/a | n/a | n/a | n/a |
| Offline drafts | V | n/a | n/a | n/a | n/a |
| Emergency / provisional | V | n/a | n/a | V (optional sex) | n/a |
| Voice and ID/insurance text to draft | X (engines mocked; sidecar built, not wired) | n/a | n/a | n/a | n/a |
| Insurance eligibility | B (no insurer agreement) | B | B | B | n/a |
| Relationships / guardians / collectors | V | V (collector) | n/a | n/a | V (dependants) |
| Bulk migration with review and rollback | V | n/a | n/a | n/a | n/a |
| Analytics | V | n/a | n/a | n/a | n/a |
| Identity events | X (contracts 1.21.0 released; the Clinic still writes audit entries, outbox wiring not done) | n/a | n/a | n/a | V |
| Saudi / UAE adapters | scaffold | scaffold | scaffold | scaffold | scaffold |
| Returning-patient "confirm your details" link | B (would disclose PHI to anyone with the link; NH-PID-10) | n/a | n/a | n/a | n/a |

### Still open (honest list)
1. Wire real OCR/speech: add upload endpoints (size limits, content sniffing, malware scan), pass the payload through the provider seam, run the sidecar on Huawei Egypt, benchmark on authorised real data.
2. Clinic identity events through the outbox now that contracts 1.21.0 exists.
3. Deploys (founder go-ahead): Clinic main, platform; add `RM_IDENTITY_KEY` before Radiology is deployed.
4. Counsel (PDPL 151/2020), native Arabic review, consent text, real WhatsApp/SMS/email, insurer agreements.
5. Calibration of matcher thresholds on a representative dataset; load test of the HTTP endpoints (only the in-memory matcher was benchmarked).
6. Pharmacy commission-statement client sends `X-Kiorly-Client-Secret`; review (see section 39c of the handoff).
