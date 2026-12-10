# V4.1 Final Closure: execution checkpoint

Master prompt: `Kiorex_Kiorly_V4_1_Final_Closure_Deployment_Master_Prompt.md` (8 Dec 2026 audit baseline). Resume from the exact SHAs below, not from this narrative.
Rules in force: flags stay OFF, no live enablement, no skip token on release-affecting code, never force-push, evidence labels only.
Last updated: 9 Dec 2026 (Phase A session, second pass).

## Phase status

| Phase | Status | Owner session | Notes |
|---|---|---|---|
| A1 Platform OpenAPI | CI in progress at update time | coordinator + Phase A | regenerate commit `4140f141`; CI run 48308402352 (api job still running). See "Open runs" |
| A2 Contracts generated drift | DONE (green) | coordinator | `ca33cfb` CONTRACTS_VERSION 1.82.0, run 48308808157 success |
| A3 Workspace architecture | FIXED, CI pending | Phase A | two named violations fixed at source plus four latent failures found; see below |
| A4 Staff app CI | ALREADY GREEN | Phase A | no fix needed; see below |
| A4 Clinic CI / Deploy to AWS | FIXED earlier, re-qualification running | Phase A | see below |
| B identity, D surgical, E finance | other sessions | | not touched here |
| H registry rebuild, I deploy | not started | | |

## A3 Workspace architecture fitness

Reproduced on fresh clones of every repo exactly as `architecture.yml` does (private erx-core included), then ran `platform/npm test`: 355 tests.

Named violations (both fixed at the source, baselines NOT weakened):
1. Clinic `appointment-reminder.scheduler.ts` imported `scheduling/prearrival` (not a public surface). Added the public facade `PrearrivalService.reminderBody(tenantId, appointmentId, body, "ar"|"en")`; scheduler uses only the service. Flag OFF leaves the text unchanged. Integration test covers OFF, ON (EN, AR) and link reuse. Clinic `main` `d3083780`, `kiorex` `b7888492`.
2. Dental `money.ts` "local csv-writer": Dental already called the shared `csvWriter` (commit `6cc1695`); the committed `platform/traceability/engine-product-map.json` still carried the stale role-signature entry. Removed that entry (the ratchet baseline was not touched). Dental `913f3a3`: extracted `invoicesCsv()` and added `test/invoices-csv.test.ts` (UTF-8 BOM, CRLF, header, exact minor-unit money, formula neutralisation for `= + - @ TAB CR`, quote doubling, embedded comma/newline, Arabic, empty set).

Latent failures that CI never showed because the read token cannot clone the private `kiorex-erx-core`, so `ci-test.sh` skipped every test file that loads the registry (the "9 skipped"). All now pass with the full set of repos:
- flag drift: `patients.marketplace_acquisition` added to the recorded shared-capability list (engine `patient-marketplace-acquisition.ts`, ADR-110 evaluate-only, flag OFF).
- event drift: Dental emits `VerticalBookingHeld`, `VerticalBookingHoldResolved`, `FormSubmitted`, `InsuranceClaimStateChanged` but its manifest did not declare them. Declared via `DENTAL_CROSS_PRODUCT_EVENTS` (Dental `08dd853`). `VerticalVisitOutcome` is listed by contracts for Dental but no product emits it: recorded in `KNOWN_EVENT_GAPS` (not declared, because that would claim an emission that does not exist).
- registry snapshot regenerated after review. Review notes: new locked flags `clinic.credential_events`, `clinic.onboarding_engine`, `clinic.org_import_receiver`, `pharmacy/lab/radiology.credential_events`, `lab.credential_register`, `radiology/dental.marketplace_acquisition` (all launch-locked); Dental +4 events. **NEEDS FOUNDER/OWNER REVIEW:** the snapshot also records the Radiology manifest as `GA` with `radiology.enabled`, `.queue`, `.pacs.dicomweb` and others now default-ON and no longer launch-locked (and `radiology.safety.rule_approval` unlocked). That comes from the Radiology repo's own manifest and catalogue (the catalogue agrees), not from this session. Confirm it is intended.
- tenancy structural test was always skipped in CI (it looked for the Clinic at `../kiorly-clinics-management`, CI clones it as `clinics-management`). Path resolution fixed; it now runs and found `ClinicalInstrumentLicence` (platform-level licence clearance per instrument code, written only by a platform super admin, no tenant or patient data) which is recorded on the reviewed GLOBAL list.

Skips after the fix (2 of 355, both legitimate): `evidence file (WRITE_EVIDENCE=1)` is an opt-in writer; `real Postgres` provider-host test needs `PG_TEST_URL` and was executed separately on a private database: 8/8 pass.

External action FA-01: **done 10 Dec** (the secret `WORKSPACE_READ_TOKEN` was created; `architecture` run 48571420659 on `104ff5c`: 412 pass, 0 fail, 4 skipped, every repository cloned). The notes above about the gate being red describe the time before that.

## A4 Staff app (`kiorly`)

Red at `8e1e8c57` (run 48083902512, minimatch override). Fixed by `b51a621d` (glob override 14.0.6+), run 48084516942 success including production and full npm audit. No newer commit on `origin/main`. No further change.

## A4 Clinic Deploy to AWS

`960a7937` failed in run 48065139080, step "Integration tests (api)" (PL-01 versioning test expected the old Team list price). Fixed by `12945784`, Deploy to AWS run 48067808824 success. The later `7fc6f8f6` (patient-identity 0.2.3 vendor) was `[skip ci]`; `d3083780` (non-skip) now re-qualifies it.

Local full Clinic CI list before the push (private DB on localhost:5433, database `test_closure_a`; no live data touched): typecheck pass; web unit pass; api unit 297/297 (the one failing `contracts-pin` test only runs when the contracts repo sits next to the Clinic and fails because the Clinic pins contracts 1.79.0 against 1.82.0, a local-only drift signal, not part of CI); api integration 1450 run, 1448 pass, 1 skipped (opt-in live GrowthEvidence), 1 file failed only because my first database was not named `test_*` (COM-3 guard) and passed with 15/15 together with E03 tenant isolation on a `test_*` database; money-path coverage gate pass; api and web build pass. Playwright golden/telehealth E2E not run locally (left to CI).

## Open runs (fill in the final result when terminal)

| Repo | SHA | Run | Status at last update |
|---|---|---|---|
| kiorex-platform | `4140f141` | https://github.com/mshall/kiorex-platform/actions/runs/48308402352 | in progress (api, SEO jobs) |
| kiorly-dental | `913f3a3` | https://github.com/mshall/kiorly-dental/actions/runs/48310514973 | in progress |
| kiorly-dental | `08dd853` | https://github.com/mshall/kiorly-dental/actions/runs/48310844175 | in progress |
| clinics-management main | `d3083780` | https://github.com/mshall/clinics-management/actions/runs/48312777019 | Deploy to AWS queued |
| kiorex-workspace | (this commit) | architecture workflow | pending (will still skip registry files until the token is fixed) |

## Other repos CI (last seen green on their tips)
contracts `ca33cfb` 48308808157; patient-identity `d30fcc4f` 48310435663; pharmacy `8b50987d` 48087131299 + deploy 48089229791; lab `fe4e7026` 48054041730 + deploy 48055106498; radiology `9c1dc710` deploy 48087386358; account `2ef46717` deploy 48034421927; pay-contract `2fe92444` security scan 47834802383; staff app `b51a621d` 48084516942; erx-core private, runs not visible to this token (UNVERIFIED).

## Follow-ups found (not fixed here)
- Clinic pins contracts 1.79.0 and Dental pins 1.73.0 against index 1.82.0: both repos' own pin-lag tests (local sibling only) fail; a vendor-and-sync of the contracts tarball is needed (release-affecting, separate change).
- Dental `kiorly-dental` `test:arch` shows the same pin-lag failure locally.


## Update 2 (9 Dec, later)

- Platform `ci`: the 4140f141 failure was NOT the OpenAPI step. Integration failed first, so "OpenAPI is current" never ran. Cause: `growth-campaigns` ceiling test depended on the run date (default 30-day window splits the budget across two calendar months; from the 9th neither month reaches the 1.5M ceiling). Fixed in the test (platform `b4511720`: both campaigns run on days 2 to 22 of next month). `trust.int` hook timeout was a one-off runner stall (passes in 8 s locally, passed on the next run). Platform `ci` on `b4511720`: run 48320937563 SUCCESS, all 7 jobs, including OpenAPI current and Redocly lint (A1 confirmed on that SHA). `897477e6` run 48324511875: see final table.
- Clinic: the Deploy to AWS run for `d3083780` was cancelled by the newer push `5e465a9f` (patient-identity 0.3.0), which contains the facade commit: run 48313778549 SUCCESS. Coordinator reports the Clinic now deployed at `ad3fa4a7`.
- Workspace `architecture`: green on `b067be6c` (48313065163), `cc7aa30a` (48317105494) and `46d7147b` (48324642774).
- Staff app `kiorly`: no fix needed; the red SHAs `8e1e8c57`, `a034bfdb` are history; head `b51a621d` green (48084516942).
- `workspace e2e` (manual and nightly, never ran on GitHub before): fixed three stack-start causes (`af12324` per-service DATABASE_URL for the builds, `e7a89b9` Clinic API falls back to `.env.example` and the hidden log folder is uploaded, `73be7db` syntax error in `scripts/ops-sync.mjs`). The stack now starts; the suite itself fails 34 of 613 tests in 15 files (run 48328858053). Classified in the shared notes folder, `phase-a-e2e-triage-2026-12-09.md`. NOT fixed yet: several need an owner decision (plan matrix for BASIC orgs, money amounts, assistant default language) and must not be weakened to go green. Status: BLOCKED_ON_DECISION for those, safe CI-environment and fixture fixes still open (SSR bundle build, Clinic kill step, lab identifiers, `field` module).

## Update 3 (V4.2 Wave 1, CI / architecture stream)

| Item | State | Evidence |
|---|---|---|
| `workspace e2e` | GREEN on GitHub: all four steps (main suites, nurse+lab, security, real-Passport widget). 547 passed / 68 skipped, 5/5, 31/31 on the last run that reported them | run 48454925771 (56a94a1f) |
| Product defect: flag-paused listings stayed paused after a restart | fixed on Clinic `kiorex`; `main` not pushed | clinics-management 50699ba3 |
| Product defect, OPEN: Clinic "today" follows the server calendar, not `Clinic.timezone` | NOT fixed. In Cairo, appointments 00:00-02:00 fall on the previous day; suite 16 fails in that window and between 22:00 and 24:00 UTC. Test left unchanged | `mobile.service.ts`, `common/reporting-range.ts`, `appointments.service.ts` |
| New listings get a public page only at the next slug backfill (start-up, then every 15 min) | by design today; a provider's share link can 404 for up to 15 min | `growth/seo/slug-bootstrap.service.ts` |
| Platform `ci` | GREEN. Integration split into 4 shards (about 19 min; the single job was cancelled at 90). Two one-off 500s in earlier runs (patient dependants, dental unlink) are NOT root-caused; CI now logs 500 stacks | run 48454926448 (3cbc7fb7) |
| Real product defect found by suite 32 | fixed: a send refused by the notification layer was logged SEND/OK (no duplicate was sent) | platform 141bda9f |
| Missing mandatory repo | the governance gate FAILS (was: skip). Was red until FA-01, done 10 Dec | workspace 653264c |
| Package compatibility | `SHARED_PACKAGE_COMPATIBILITY_MATRIX.json` (static: hashes, lockfile integrity, runtime imports). Consumers lag contracts/engines; pay-contract 1.3.0 differs between repos in `.d.ts` files only | workspace f032b33 |
| Feature-gate drift | `platform/registry/feature-gates.json` + test (Radiology). Caught the new `radiology.financial_intelligence` (OFF, locked) the same day. FA-02 done 10 Dec | workspace 653264c, 73883f6 |
| Command-center import violation | fixed on Clinic `kiorex`; `main` waits for FA-03 | clinics-management c26bfc26 |

Behaviour the e2e fixes now assume (founder should know): paid Solo includes the staff app; marketplace fees follow the seeded defaults
(pharmacy 2%, min EGP 5; lab 3%, min EGP 10). Not done: runtime flag values (UNVERIFIED), consumer integration tests per package version,
two governance tests skipped by design (evidence writer, `PG_TEST_URL` real-Postgres test).

## Next executable step
1. Watch the open runs above to a terminal state; fix any failure at its source and update this file with the final conclusions.
2. Confirm the workspace `architecture` run on the commit that carries this file.
3. Then Phase H registry rebuild (coordinator) and Phase I release manifest.

## Independent qualification workstream (9 Dec 2026)

**Production verdict from this workstream: NO-GO (unchanged).** Nothing here is deployed verification.

| Area | State | Where |
|---|---|---|
| Maturity rubric (frozen before scoring) | Frozen | MATURITY_RUBRIC.md |
| Clinical hazard register | Draft, 38 hazards, not clinically signed, controls unverified | CLINICAL_SAFETY_HAZARD_REGISTER.md |
| Synthetic businesses and identities, scorer | Built, reproducible | `platform/qualification/sim/` |
| Product detectors scored (precision/recall) | NOT RUN | waits for product sessions |
| Secrets, dependency, supply chain | Run; test files not triaged | SECURITY_QUALIFICATION_REPORT.md |
| Authorisation, session, MFA, files, webhooks, replay, rate limits | NOT RUN | |
| Restore, PITR, outbox/inbox, audit tamper | Run on laptop | DISASTER_RECOVERY_RESULTS.json, CONCURRENCY_TEST_RESULTS.json |
| Deployed rollback and RTO/RPO | NOT VERIFIED | |
| Performance | Matcher only | PERFORMANCE_AND_CAPACITY_RESULTS.json |
| AI budget atomicity, standalone continuity, 18-provider rehearsal | NOT RUN | |
| Competitive matrix | Public sources, partial | COMPETITIVE_BENCHMARK_MATRIX.md |
| Maturity scores | NOT SCORED | |

Defects reported: D-QUAL-01 (identity matcher 0.2.3: a one-letter given-name typo returns NO_MATCH, score 0.59, even with birth date, sex and mobile agreeing; repro `cd platform/qualification/sim && EXPLAIN=1 node empi.mjs 10000 5200`) and D-QUAL-02 to 05 (SECURITY_QUALIFICATION_REPORT.md).

## Onboarding, acquisition, migration, pricing (9 Dec)
Qualification: `PROVIDER_ONBOARDING_QUALIFICATION.md`, `PATIENT_ACQUISITION_QUALIFICATION.md`, `MIGRATION_QUALIFICATION.md`. All three are NO-GO / PARTIAL; flags OFF; no commercial terms changed. Open founder action: approve merging Clinic branch `v42/acquisition-binding` into `main` and `kiorex` (it deploys the live pilot and adds a PlanPrice immutability trigger).

### Onboarding / acquisition / migration: platform push and CI (10 Dec 2026)
- kiorex-platform `main`: f274cde5, 8f6eae88, 07e33d42, d5a71fec (claim journey, import error and assurance reports, OpenAPI, tests).
- Local on the rebased tree: typecheck and lint clean; unit 2576 passed; web 517, ops 504; targeted integration 41/41. Full integration before the rebase: 2103 passed, 1 failed (EMPI response schemas, since fixed upstream by 3b910a73).
- CI run 48418519102 (d5a71fec): all jobs green except `api`: one failure, `dental-care.int.spec.ts` unlink returned 500 instead of 404; 10/10 passed in three local runs; cause UNVERIFIED (treat as intermittent until reproduced).
- Later commits by other sessions are red for other reasons: run 48423378382 (40b34f2d) `api` fails KXM-AC-03 dependants and five imaging results proxy results; run 48424916661 (f82a6107) `secrets` fails.
- Clinic fixes remain on branch `v42/acquisition-binding` (9e93678a, 868439f2), not merged: a merge to `main` deploys the live pilot and needs founder approval.

## V4.3 Wave 1: gates stream (10 Dec 2026)

Master prompt V4.3 (founder copy, not committed: this repo is public). Other Wave 1 streams (platform, finance, clinic) record their own results.

| Requirement | State | Evidence |
|---|---|---|
| §6 CI | latest completed runs green on Platform 83ebf62f, Clinic f9d61ddb, Dental 33db2134, Radiology 4a103d46, Lab d4d678bb, Pharmacy abe0df06, contracts ca33cfb, identity d30fcc4; workspace `architecture` red then (FA-01 only), green since run 48571420659 | runs 48533384231, 48533762259, 48533998376, 48535334766 |
| §7 architecture gate | passes in CI since FA-01 (10 Dec) | run 48571420659: 412 pass, 0 fail, 4 skipped |
| §8 E2E skips | classified; the five suites that had no CI step now have one (run 48554939785, all five passed) | E2E_SKIP_CLASSIFICATION.md |
| §9 packages | matrix regenerated; no pin changed | SHARED_PACKAGE_COMPATIBILITY_MATRIX.json |
| §10 flags | drift reported; no flag changed (FA-02 confirmed 10 Dec) | FEATURE_GATE_GOVERNANCE_REPORT.md |
| §11 branches | reported; nothing pushed to Clinic (FA-03 open) | FOUNDER_ACTIONS_REQUIRED.md |
| §32 accounting | ADR-113 accepted by the founder 10 Dec (FA-04 done); not implemented here | _docs/adr/ADR-113-canonical-accounting-model.md |
| §120 registry | one registry, 214 rows, 110 not yet assessed | CONSOLIDATED_REQUIREMENT_REGISTRY.json (`node platform/registry/requirements-build.mjs`) |

Next executable step: owning sessions classify their NOT_ASSESSED rows in `requirements-build.mjs`; contracts adds the flags missing from its catalogue;
run the full regression (five own-stack jobs are now in `e2e.yml`) on the release candidate. No deployment was made by this stream.

## V4.3 Waves 6 and 7: independent parts (10 Dec 2026, gates stream)

| Requirement | State | Evidence |
|---|---|---|
| §120 registry | all 214 rows have a status (static review; none VERIFIED_COMPLETE) | CONSOLIDATED_REQUIREMENT_REGISTRY.json, `platform/registry/assessments.mjs` |
| §98 to §100 simulation | twelve-month injected-problem run on the shared detector engine: every injected case found once with the expected amount, no finding on normal or boundary rows. Conformance of the shared engine only; product adapters and screens are not scored | `node platform/qualification/sim/longitudinal.mjs`, `platform/test/qualification-sim.test.ts` |
| §103, §104 maturity | rubric v1 already frozen; scorecards blank (NOT SCORED) | PRODUCT_MATURITY_SCORECARDS.json |
| §107 release candidate | skeleton; no candidate chosen | IMMUTABLE_RELEASE_CANDIDATE_MANIFEST.json |
| §130 go / no-go | skeleton; no row decided | FINAL_GO_NO_GO_MATRIX.md |
| §8, §105 own-stack E2E suites | CI job per suite, merged to `main`; run 48554939785: all five passed (not release-candidate evidence) | `.github/workflows/e2e.yml` |

## V4.3 waves 7 to 8 preparation, 10 Dec 2026

Re-run on the heads of the day (synthetic data, local containers, a heavily loaded laptop, so no timing from it counts):

| Work | Result | Evidence |
|---|---|---|
| §98 synthetic businesses | reproducible; oracle matches injection; no product loaded | `VIRTUAL_BUSINESS_SIMULATION_RESULTS.json` |
| §100 injected problems | data for all 21 types; shared engine (10 rules) finds all, no control raised; **no product path measured** | `BUSINESS_PROBLEM_DETECTION_RESULTS.json` |
| EMPI 10k and 100k | no wrong person verified (library 0.3.0); 1M not re-run | `platform/qualification/results/empi-*.json` |
| Migrations and restore, six products | all migrations apply to an empty database; restored content identical | `DISASTER_RECOVERY_RESULTS.json` |
| Outbox, inbox, audit chain | no lost or duplicated effect; R-QUAL-01 unchanged | `CONCURRENCY_TEST_RESULTS.json` |
| Secret scan and dependency audit | re-run; no file flagged beyond the 9 Dec scan; triage not repeated | private notes |
| §105 workflows, §106 negatives | mapped to located tests; several have none | `E2E_AND_NEGATIVE_COVERAGE.md` |
| §101 read latency, four products | no errors or deadlocks at 1, 10 and 25 concurrent; one product's tail grows with concurrency, passed to its owner privately | `PERFORMANCE_AND_CAPACITY_RESULTS.json` |
| §107 manifest | observed commits, migrations, package hashes, CI runs; **not a candidate** | `IMMUTABLE_RELEASE_CANDIDATE_MANIFEST.json` |
| Wave 7 plan | written, not started | `FINAL_REGRESSION_AND_RC_PLAN.md` |

**Cannot be qualified now:** maturity scores (§103), anything deployed (wave 8 is not authorised), capacity (§101 beyond a read baseline), competitive
position against verified evidence (§102 stays vendor-page claims), live providers, clinical, accounting, legal and external security review, real-world
operation. The standing verdict stays **NO-GO**.
