# Estimate-only engines: real test pass (1-2 Dec 2026)

Scope: the 29 engines that were ESTIMATE-only (E01 E04 E06 E08 E09 E10 E11 E12 E13 E14 E15 E16 E17 E18 E23 E24 E25 E26 E28 E29 E33 E35 E36 E39 E41 E44 E45 E48 E49; list verified against the scores file). Everything ran on **private synthetic databases** (Docker Postgres 16 on 127.0.0.1:55610 and :5433, created for this pass, seeded with the products' own synthetic seeds). The live Clinic stack and Dr Ahmed's data were never touched. Nothing deployed, no tofu apply, no real credentials, no real provider.

## Baselines (clean checkouts of origin at the SHA shown)
| Suite | Command | Result |
|---|---|---|
| Clinic API unit (main a299e124) | `npm run test:unit -w api` | 1826 tests, 1824 pass, 0 fail, 2 skipped |
| Clinic API integration (a299e124, seeded DB) | `npm run test:integration -w api` | 1122 tests, 1121 pass, 0 fail, 1 skipped |
| Clinic unit after this pass (a4f0d6ae) | same | 1832 tests, 1830 pass, 0 fail, 2 skipped (+6 new) |
| Pharmacy (1a64da1+) unit / e2e | `npm run test:unit`, `npm run test:e2e` | 395 (394 pass, 1 skipped) / 389 pass |
| Lab unit (after fix) / e2e | same, with `TEST_DATABASE_URL` | 464 pass / 474 run, 472 pass, **2 fail = environment**: `integration-contract-1180` needs `KIOREX_FLAGS_URL`, `tenancy-rbac` needs `JWT_SECRET` unset; both files re-run with the right env: 15/15 pass |
| Workspace `platform` (6ef14c1) | `npm test` | 159/159 (151 + 8 new) |
| kiorex-contracts (990c4a9) | `npm test` | 513/513 (+2 new) |
| kiorex-patient-identity / erx-core | `npm test` | 231/231, 51/51 |
| Passport (kiorex-account 2e15879) | `npm run test` with DB on :5433 | 518 pass, **1 fail** (`mfa-policy.test.tsx` Arabic RTL axe check), 10 skipped |
| kiorex-platform API unit (ad2a809) | `npm run test:unit` | 2252 pass, **1 fail** (`public-site/url-policy`: robots Disallow misses `/:cc/preferences`, `/:cc/invite/:code`), 3 skipped |
| kiorex-platform API integration, subset of 20 suites (booking, catalog, commission*, consent, engagement, messaging, home-visits, public-site, site-plans, whatsapp-booking, growth-referral, channel-config) | `jest --selectProjects integration --runInBand --testPathPatterns ...` | 260 pass, **1 fail** (`public-site` sitemap test hard-codes `lastmod` 2026-11; fails from 1 Dec: a test defect, not a product defect). The full 110-suite run was abandoned after the laptop slept (timeouts); **not claimed**. |

Failed or skipped tests are not passes and are listed above; the three non-environment failures (Passport a11y, platform url-policy, platform sitemap date) belong to other sessions' areas and were not touched.

## Defects found by the new tests (all fixed, additive, kill-switched, both Clinic branches)
| ID | Engine | Defect (red evidence) | Fix | Commits |
|---|---|---|---|---|
| E29-G1 | E29 | 6 of 8 parallel invoice requests for one clinic failed on the `(clinicId, invoiceNumber)` unique index (read-then-insert number) | retry on P2002 with the next number | Clinic kiorex 9258632e, main a4f0d6ae |
| E13-G1 | E13 | 10 parallel front-desk bookings of one clinician slot stored 10 appointments (conflict check outside the transaction, no DB constraint) | per-clinician advisory lock and re-check in the booking transaction; `APPOINTMENT_BOOKING_LOCK=off` restores old behaviour | same commits |
| E14-G1 | E14 | 12 simultaneous check-ins got tickets 1 (x10) and 2 (x2) (MAX+1, no lock) | per-clinic advisory lock in `nextQueueTicket`; `QUEUE_TICKET_LOCK=off` | kiorex e128ab27, main ec58aec6 |
| E06-G1 | E06 | shared flag gate compared market codes case-sensitively (an OFF for `EG` ignored for context `eg`: **fail-open**), overflowed the stack on a dependency cycle, treated `expiresAt == now` as live | fixed in `platform/engines/flag-gate.ts` (8 tests); Lab normalises the market locally. `@kiorex/engines` package **not rebuilt or re-versioned** (owner decision) | workspace 6ef14c1, Lab a6df4fb |

Findings not fixed (no invented data or policy):
- **E16-G1**: controlled-drug eRx is blocked only inside the pure trust policy, and only when `ERX_TRUST_ENFORCE` is on; the sign path passes `drugClass: "STANDARD"` and the drug catalogue has no controlled flag, so a controlled drug is not detected at issue time. Needs a classified catalogue (a Egypt regulator list; do not invent). eRx legal validity stays unclaimed (new test proves no output claims it).
- **E19/E46/E48 PHI**: 20 of 141 event schemas declare PHI-like fields (care plans, home visits, lab order/results shared, prescriptions, referral, verification notes). Most are consent-bound "shared" events by design; the list is now a ratchet (`kiorex-contracts/test/phi-events-baseline.json`) and each needs a documented consent/purpose review. Not a compliance claim.
- E48 exists three ways (Clinic day digests over (createdAt,id); Pharmacy and Lab checkpoint chain from `@kiorex/engines`). Edit, delete and back-dated insert are detected in all three (Clinic e48 20 tests, Pharmacy audit-chain 5, Lab audit-integrity 9, all green); they do not share an algorithm.

## Per-engine evidence (counts are pass/total from the runs above; unit + integration/e2e per product)
Clinic groups are file globs per engine (`clinic-eng.sh`, run on a299e124 before the new tests, so new files are in the "new tests" column); a file can serve more than one engine.

| Engine | Clinic unit | Clinic integration | Pharmacy e2e | Lab e2e | New tests |
|---|---|---|---|---|---|
| E01 | 50/50 | 22/22 | 18/18 | 27/27 | - |
| E04 | 33/33 | 8/8 | - | - | - |
| E06 | 214/214 | 8/8 | 12/12 | 14/14 | parity matrices Clinic 1,764 + Lab 8,640 + Pharmacy 8,640; platform 8 |
| E08 | 70/70 | 33/33 | - | - | - |
| E09 | 31/31 | 23/23 | - | - | - |
| E10 | 76/76 | 97/97 | 27/27 | 18/18 | - |
| E11 | 22/22 | 3/3 | - | - | - |
| E12 | 18/18 | 11/11 | - | - | - |
| E13 | 48/48 | 38/38 | - | - | 4 |
| E14 | 5/5 | - | - | - | 2 |
| E15 | 23/23 | 43/43 | 18/18 | 19/19 | - |
| E16 | 46/46 | 36/36 | 44/44 | - | 5 |
| E17 | 36/36 | 36/36 | - | 53/53 | - |
| E18 | 11/11 | 19/20 (1 skipped) | - | - | - |
| E23 | 3/3 | 5/5 | 25/25 | 28/28 | - |
| E24 | 13/13 | 6/6 | 12/12 | 14/14 | - |
| E25 | 7/7 | 23/23 | - | 32/32 | 5 |
| E26 | - | - | 22/22 | 10/10 | 3 (Pharmacy) |
| E28 | 56/56 | 44/44 | 33/33 | 30/30 | - |
| E29 | 30/30 | 43/43 | 34/34 | - | 7 |
| E33 | 24/24 | 21/21 | 6/6 | 5/5 | - |
| E35 | 77/77 | 48/48 | 8/8 | 8/8 | - |
| E36 | 88/90 (2 skipped) | 76/77 (1 skipped) | 21/21 | 18/18 | - |
| E39 | 36/36 | 25/25 | - | 11/11 | - |
| E41 | 4/4 | 4/4 | - | - | - |
| E44 | 26/26 | 1/1 | 6/6 | 3/3 | - |
| E45 | 39/41 (2 skipped) | 8/8 | 11/11 | 43/43 | - |
| E48 | 26/26 | 17/17 | 5/5 | 9/9 | - |
| E49 | 11/11 | 9/9 | 3/3 | 18/18 | - |

Not separately run per engine (covered only by the whole-suite baselines): **E04 beyond Clinic**, **E08, E09, E11, E12, E18, E41, E49 in Pharmacy/Lab and the Kiorex platform** (E36/E41/E25/E39 on the platform ran in the 20-suite subset only). E10 also has the 231-test patient-identity package. **Engines still lacking evidence**: E08 country tax/terminology beyond Egypt (no other market pack exists), E12 FHIR export (none in Clinic), E15 cross-vertical order (three shapes, no shared test), E35 activation (blocked by counsel gate FD-10), E39 real WhatsApp/telehealth providers (FD-04 vendor), E45 live PACS/DICOM, E48 cross-product chain parity (different algorithms), E49 at scale and any real-environment proof (Gate F). Scores of these stay capped.

## Round 2 (2 Dec 2026): E16 controlled-drug P0 and follow-ups
| Place | Change | Red then green | Commit |
|---|---|---|---|
| Clinic (issue) | `EncountersService.finalize` refuses CONTROLLED_NOT_PERMITTED before any other gate: catalogue `DrugProduct.controlledSchedule` (additive nullable column, migration `20270318110000`) or market deny list `clinicalConfig.erxControlledIngredients`; no flag, no setting lifts it; dataset import maps `controlledSchedule` | `e16-controlled-block.integration.test.ts`: 3 of 4 failed first, 4/4 after; pure guard tests in `e16-erx-claims.node.test.ts` | kiorex 2203892a, main 921976a9 |
| Pharmacy (intake, validate, line choice, dispense) | inbound PrescriptionIssued with a controlled item or a scheduled catalogue ingredient: 422 CONTROLLED_NOT_PERMITTED, nothing stored; validate, setLineDrug and dispense also refuse for KIORLY_E_RX; not behind ERX_TRUST_ENFORCE | `test/e16-controlled-erx.e2e.test.ts`: 3 of 4 failed first, 4/4 after; old `erx-signature` test updated (a controlled eRx is now refused at intake) | 9b4c6bf |
| Platform relay | `parseRxEvent` rejects a PrescriptionIssued with a controlled item | `rx-relay-controlled.unit.spec.ts`: 4 failed first, 5/5 after; unit suite 2257 pass, only the old url-policy failure | 9f43e6c |
| erx-core | rules locked by `controlled-p0.test.ts` (no code change; rules were already right) | 3/3 | 5a36f7d |
| Engines package | the E06 fix already ships in `@kiorex/engines` 0.8.0 (published by another session); Lab adopted 0.8.0: typecheck clean, unit 464, flags/providers/audit e2e 34/34 | n/a | Lab 9ddb84a |

Clinic after round 2: unit 1834 (1832 pass, 2 skipped); clinical + encounters + marketplace integration 207 (206 pass, 1 skipped). Pharmacy unit 398 (397 pass, 1 skipped). Pharmacy full e2e: first run 395/396 (the one failure was the superseded erx-signature expectation, since updated); a confirming rerun and the kiorex-platform 150-suite integration run were still in progress when this was written and are **not claimed**.

Known limits: free-text drugs on no list are not detected by the Clinic (needs the regulator drug list: founder/regulator action); Clinic verification of an already-issued legacy snapshot is unchanged.

### How to rerun on a private DB (gotchas)
- Postgres containers on 127.0.0.1 only (`postgres:16-alpine`, port 55610; Passport needs a second one on 5433 with DB `kiorex_account`). Never point at the live Clinic.
- Clinic: `DATABASE_URL=.../clinic_t JWT_SECRET=... CI=true NODE_ENV=test PDPC_EGYPT_LAUNCH_GATE_BYPASS=1 ALLOW_DEMO_SEED=true SEED_PILOT_TENANTS=true`, then `prisma migrate deploy`, `db:seed`, `db:seed:demo`, `db:seed:mobile` (integration tests need the seeded organisations), then `npm run test:unit|test:integration -w api`. Migration folders are named 2027xxxx: new ones must sort after `20270318100000`.
- Pharmacy/Lab: `TEST_DATABASE_URL` on a fresh DB; Lab needs `JWT_SECRET` UNSET and `KIOREX_FLAGS_URL=http://localhost:4000/api/v1/control/v1/flags/snapshot` for two files; use `npm run db:test:prepare` first.
- kiorex-platform: `TEST_DATABASE_URL`, `NODE_OPTIONS=--experimental-vm-modules`, `jest --selectProjects integration --runInBand` (150 suites, long; keep the machine awake). After a fast-forward run `npm install` (vendored tarballs change) and restore `package-lock.json` before rebasing.
- Do not clone the workspace repo for edits (very slow); commit docs from the shared checkout touching only your own files; others leave dirty files there.

### Confirmation runs (2 Dec 2026, after round 2)
- **Pharmacy e2e on 9b4c6bf (with the E16 change): 396 of 396 pass**, 0 failed, 0 skipped (after `npm install` for the newer engines tarball; before it every test failed with "sigv4 undefined", a stale install, not a code defect).
- **kiorex-platform full integration run (150 suites, private DB, 1928 s, ad2a809 plus others' commits arriving mid-run): 144 suites passed, 5 failed, 1 skipped; 1733 tests passed, 13 failed, 1 skipped.** The 5 failures: `public-site` (sitemap test hard-codes lastmod 2026-11: test defect, from 1 Dec); `growth-cohorts` (flaky: passes on rerun); `messaging-real` and `channel-config` (stale install after a rebase: pass after `npm install`, 36 of 36 with demo-data excluded); `demo-data` (fails on a reused database because a row from an earlier run survives; not re-verified on a fresh database). Unit suite: 2257 pass, 1 old failure (`url-policy`).
- E24 price-publish race test: not committed (fixture error); copy in the session notes folder. Not claimed.

## Round 3 (2 Dec 2026): races, duplicates and isolation
| Engine | Result | Evidence |
|---|---|---|
| E24 | defect fixed | publish race red (versions 1,2,3,4,4,4,4,4) then green; Clinic kiorex 35246d55, main fcdceea3; `PRICE_PUBLISH_LOCK=off` restores old behaviour |
| E33 | defect fixed | 7 of 8 parallel dunning runs threw an invalid status transition (red), green after re-reading stored status; kiorex 9096a4dd, main 5d6b4440. Renewal run was already covered by an 8-parallel test |
| E17 | no defect | Lab: 6 parallel signings = 1 version, 6 parallel releases = 1 record, cross-lab 404 (3 tests) |
| E11, E12 | no defect | Clinic service-level isolation and authorization, 4 tests (kiorex 7c1ae412, main 732efe3e) |
| E35, E15, E39 | no new test | existing: revenue-share engine unit tests, commission intake 8-parallel test, lab orders parallel test, outbox delivery unit tests; no new race test written; activation stays off |
| E04 E09 E36 E41 E49 E01 E08 E10 E18 E23 E28 E44 E45 E48 | no new test | covered by the all-routes isolation sweeps (Clinic 927 routes, Pharmacy, Lab) and existing suites only; explicit per-engine tests not written in this pass |
| platform tests | fixed | `public-site` sitemap test no longer hard-codes November (kiorex-platform 4a39eb1); `demo-data` and `public-site` pass 35/35 on a fresh database (the demo-data failure was a reused-database artefact) |

Still failing and not mine: platform unit `url-policy` (robots Disallow misses `/:cc/preferences`, `/:cc/invite/:code`: needs a robots change in the web app), Passport `mfa-policy` Arabic RTL axe check.

## Round 4 (2 Dec 2026): last groups, final per-engine position
New defects fixed (red then green, kill switches, additive): **E01** refresh-token reuse (15 of 24 parallel uses minted live sessions); **E39/E46** outbox double delivery in Clinic, Lab and Pharmacy (up to 4x per event). New passing tests without a defect: **E04** branch scope, **E41** reviews isolation.

| Engine | Position | Why / where |
|---|---|---|
| E15 | existing suites only | Lab `electronic-orders`/`lab-network` and Clinic `cl06`/`lab-orders` (parallel create tested in `lab-orders.integration`); three order shapes, no shared engine to test: needs the design decision (G-xx) |
| E35 | existing suites only | engine unit tests (`mn02`), commission intake 8-parallel (`cr10`), Lab/Pharmacy statement e2e; activation is counsel-gated, no new test written, activation stays OFF |
| E08 | existing suites only | markets/tax-pack tests (70 unit + 33 integration); only Egypt exists, so no second-country behaviour is testable |
| E09 | existing suites only | verification flow tests (31 + 23); decision race not written |
| E10 | existing + package | patient-identity package 231 and Clinic 76 + 97 |
| E18 | existing suites | radiology-referral integration covers tenant isolation, idempotent issue, duplicates, amend, cancel |
| E23 | existing suites only | catalogue tests (Clinic 3+5, Lab 28, Pharmacy 25) |
| E28 | existing suites only | home-visit and nurse flows (56 + 44) |
| E36 | existing suites only | marketplace booking incl. parallel booking (`kx04`) |
| E44 | other session | `common/e44-state-machines.node.test.ts` (written by the traceability session; executed in the Clinic unit run) |
| E45 | existing suites only | contract compat tests and gateway suites; live PACS/DICOM cannot be tested locally |
| E48 | existing + other session | tamper tests in all three products; no cross-product algorithm parity (different algorithms by design) |
| E49 | other session | `reports/e49-reporting-integrity.integration.test.ts` (P&L equals ledger, tenant isolation) |
| E12 | other session + mine | `fhir/e12-fhir-export` (written by another session) plus my isolation tests |
| E15 E35 E09 E36 E23 E28 E45 E08 E10 | not newly tested | no new engine-level test written here; the all-routes isolation sweeps (Clinic 927 routes, Pharmacy, Lab) cover cross-tenant read, write, list and id guessing for their routes |

Cannot be tested locally (written reasons): real WhatsApp/SMS/email/payment providers (E39, E30), live PACS/DICOM server (E45), second country packs (E08), national eRx and legal validity (E16), scaled load, restore and failover (all engines, Gate F), counsel-gated commission activation (E35).

## Round 5 (3 Dec 2026): the last 13 engines, against the current origin tips
Clinic b29e964c and later, Pharmacy cdfcdfc, Lab 197560b, kiorex-platform 3af9dc9, Radiology a1ba3e6 (all fetched first). Private synthetic databases only.

| Engine | Old label (score) | New label (score) | Result | Commit |
|---|---|---|---|---|
| E08 | EXECUTED existing suites (70) | TESTED this programme (72) | FIXTURE: second market drives currency and labels | Clinic kiorex 16a5a7f9 / main c38086a6 |
| E09 | EXECUTED existing suites (80) | TESTED this programme (84) | defect fixed: double decision | kiorex 15c8f311 / main 22e8dda3 |
| E10 | EXECUTED existing suites (76) | TESTED this programme (80) | defect fixed: pool exhaustion under parallel registration | kiorex c69cf5fd / main 38e1d490 |
| E15 | EXECUTED existing suites (64) | TESTED this programme (64) | defect fixed: duplicate LabOrderPlaced | kiorex 7a4c79b9 / main 33847d96 |
| E18 | EXECUTED existing suites (70) | TESTED this programme (70) | re-run 23/23 | no code change (run only) |
| E23 | EXECUTED existing suites (72) | TESTED this programme (76) | defect fixed: two active dataset versions | kiorex 5e0ca563 / main 979dc963 |
| E28 | EXECUTED existing suites (70) | TESTED this programme (74) | defect fixed: duplicate field events | kiorex 3a8c382d + 4136f740 / main f4c8a72a + 4b0535c4 |
| E35 | EXECUTED existing suites (66) | TESTED this programme (68) | defect fixed: lost statement adjustments (activation OFF) | kiorex 3dd85d7b / main 03b84cb9 |
| E36 | EXECUTED existing suites (82) | TESTED this programme (84) | no defect: parallel retry and client scope | kiorex 3a8c382d / main f4c8a72a |
| E44 | EXECUTED existing suites (70) | TESTED this programme (70) | re-run 12/12 | no code change (run only) |
| E45 | EXECUTED existing suites (72) | TESTED this programme (74) | FIXTURE: radiology partner API, PACS drive, adapters | no code change (runs only) |
| E48 | EXECUTED existing suites (72) | TESTED this programme (72) | re-run 21/21 | no code change (run only) |
| E49 | EXECUTED existing suites (72) | TESTED this programme (72) | re-run 12/12 | no code change (run only) |

Defect class found three times this round (E10 and before it in pattern): reads on the service's own Prisma client inside a held interactive transaction take a SECOND pool connection; under pool-size concurrency the service deadlocks until the transaction times out. Worth a static audit across the Clinic (follow-up, not done here).
Environment-only failures, not code: Radiology adapters' Orthanc worklist test (the worklist folder is mounted from another checkout), Radiology backup/restore test on Postgres 16 (passes 14/14 on Postgres 17: pg_dump 17 writes `transaction_timeout`). Skipped: 23 Radiology and 12 Dental browser/axe tests (browser tooling not available).
Traceability: `engine-readiness-matrix.json` tests dimension set to FIXTURE_TESTED for the 29 engines now TESTED (edited in place; a full registry rebuild was NOT run, because the local build writes working-checkout mode over the remote-tip snapshot; `check.mjs` reports 2 pre-existing R7 items for new Lab contract events, to be fixed by a snapshot rebuild).
All 50 engines now carry executed evidence. What still caps scores: real providers (FD-04), counsel and regulator gates (E16 drug list, E35, E34, E19), one real market (E08), no live PACS (E45), duplicated code (rule 3) and no real-environment proof (Gate F).
