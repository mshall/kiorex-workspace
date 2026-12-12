# Depth Master matrix, slice D (sections 07 and 08, tests T08, T11, T13)

Date: 12 Dec 2026. Evidence labels: BUILT, FIXTURE_TESTED, LOCAL_VERIFIED, DEPLOYED_TEST, UNVERIFIED, BLOCKED. Status: verified, partial, missing, broken, gated, blocked, deferred, n-a.
Nothing here was deployed or observed on a hosted environment; every run below is local, synthetic data, mock providers, own Postgres 16 container.
Baseline commits (origin/main at the time): kiorly-marketplace `925e2540` (+2 later), kiorly-account `379aac6`, kiorly-clinic `273053dd`, kiorly-dental `fbb74a9`, kiorly-pharmacy `fdd2c20`, kiorly-lab `b66a0e8`, kiorly-radiology `f0977ac`.
PRs: marketplace #91, account #33 (merged) and #35. Repo names: marketplace = `kiorex-platform` folder.

## Commands run and observed results

| Repo (fresh worktree, `npm ci`) | Command | Result |
|---|---|---|
| kiorly-marketplace | `npx jest --selectProjects unit` (whole api) | 267 suites passed; 2774 passed, 3 skipped (pre-existing), 0 failed |
| kiorly-marketplace | integration `lead-demo-inquiry`, `leads.int`, `lead-onboarding*` (own Postgres) | 5 suites, 41 passed |
| kiorly-marketplace | integration `onboarding-import-tenants` (new) | 3 passed |
| kiorly-marketplace | `npm run lint -w apps/api`, `npm run lint --workspaces`, `npm run typecheck --workspaces`, `openapi:export` | clean, no drift |
| kiorly-marketplace | ops `vitest run` | 62 files, 489 passed |
| kiorly-account | `npx vitest run apps/kiorly-site`, `tsc -b` | 96 passed, clean (full `vitest run`: 2 dev-idp files fail only with `EADDRINUSE` on a port other local agents hold; pass alone) |
| kiorly-account | prod-like build, `validate-sitemap`, `validate-jsonld` | 72 URLs and 3 pages, 0 issues |
| kiorly-dental | `npm run test` | domain 69/69; arch 27 passed, 2 skipped; dental-api 283 passed, 21 skipped, 0 failed |
| kiorly-lab | unit `*.node.test.ts` | 552 tests, 551 passed, 1 skipped, 0 failed |
| kiorly-lab | e2e (`test/**/*.e2e.test.ts`, own Postgres) | 601 tests, 601 passed, 0 failed (own Postgres) |
| kiorly-pharmacy | unit `*.node.test.ts` | INCOMPLETE: the run hung after the architecture-fitness file under load (1 file reported, no summary) and was stopped; no result claimed. UNVERIFIED |
| kiorly-pharmacy | e2e (`run-e2e.mjs`, own Postgres) | 631 tests, 630 passed, 1 failed (`ledger-invariants` parallel customer-credit charge returned a 5xx under heavy machine load); the same file re-run alone: 11 of 11 passed. Treated as load-sensitive, not cleared as a fix |
| kiorly-radiology | `npm run test:arch` | 31 tests, 28 passed, 3 skipped |
| kiorly-radiology | `npm run test -w @kiorly/radiology-api` | 435 tests, 389 passed, **1 failed**, 45 skipped. The failure is `clamav-upload.e2e` (no ClamAV daemon here: the scanner fails closed as designed). Skips: browser tooling (axe, Integrations UI) and the Kiorly Pay joint run |
| kiorly-radiology | `npm run test` adapters package | 37 of 39 passed; the 2 failures are `clamav.test.ts` (same missing daemon), so the root chain stopped there |
| kiorly-clinic | unit `*.node.test.ts` | INCOMPLETE: the run stalled partway (no summary) and was stopped; no result claimed. UNVERIFIED |

Not run: Playwright and other browser suites, visual regression, load, the Clinic and Dental/Radiology DB integration suites other than those listed, real device classes. Those are UNVERIFIED by this slice.

## Section 07: acquisition and activation

| ID | Requirement | Repo | Code reference | Status | Change | Test and result | Evidence | Residual risk |
|---|---|---|---|---|---|---|---|---|
| 07.01 | Hero headline, supporting copy, actions (demo request unless a trial is enabled, interactive demo, compare plans) | kiorly-account | `kiorly-site/src/content.ts` HERO, `render.ts` hero | partial -> verified | Founder headline and copy applied; primary «اطلب تجربة» (no self-service trial exists, so «جرّب النظام» unused); secondary scrolls to the dashboard preview (PR #35) | `join-depth.test.ts` home test, passed | LOCAL_VERIFIED | English copy is a translation of the Arabic; native review pending |
| 07.02 | Six-sector interactive dashboard preview preserved, readable without animation | kiorly-account | `render.ts` `demoWorkspace`, `pages/render.ts` `demo` (static fallback inside the premium host) | verified | none | existing `site.test.ts` | BUILT | Licensed premium layer absent in public builds by design (gated) |
| 07.03 | Navigation reduced to products, solutions, pricing, resources, account | kiorly-account | `content.ts` NAV, `render.ts` mega menu | partial | none | n/a | UNVERIFIED | Current nav has Products, With marketplace, Workflows, Security, Plans, FAQ plus a mega menu; not reduced. Left to the web slice |
| 07.04 | Surgery moved into solutions | kiorly-account | `render.ts` `surgical()` on home, `pages/solutions.ts` | partial | none | n/a | UNVERIFIED | Still a home section |
| 07.05 | Licensed authentic UI captures, synthetic content, no fake outcomes | kiorly-account | `kxm-demo-tag` "Demo data" labels, `premium` loader | gated | none | `site.test.ts` claims guard | BUILT | Real captures depend on private package licence |
| 07.06 | Vertical page: buyer | kiorly-account | `pages/products.ts` `who` | verified | contract test added | `join-depth.test.ts` x12 pages: passed | FIXTURE_TESTED | none |
| 07.07 | Vertical page: three costly problems | kiorly-account | `pages/products.ts` `challenges` | verified | contract test (exactly 3, both languages) | passed | FIXTURE_TESTED | wording is the team's, not customer-validated |
| 07.08 | Role-specific interactive day | kiorly-account | `roles`, `demo` tabs | verified | none | existing | BUILT | demo figures are illustrative and labelled |
| 07.09 | Standalone and connected workflows explicit, marketplace-only/light entitlements not invented | kiorly-account | `content.ts` MODULES standalone/connected, `plans.ts` (plans come from the platform) | verified | none | `plans.test.ts` | FIXTURE_TESTED | none |
| 07.10 | Migration, training, support, pricing, data portability, approved customer evidence, FAQ, preselected CTA | kiorly-account | `pages/practical.ts`, `pages/render.ts` | partial | New practical section on all six pages, each row stating only what is true; CTA preselects product and type | `join-depth.test.ts`: no digits/durations/guarantees, same rows in both languages, portability row says disconnecting keeps records | LOCAL_VERIFIED | Training, support, evidence rows are honest "not yet / ask" because the business has not confirmed them (BLOCKED on human content) |
| 07.11 | Setup effort, availability and limitations shown honestly | kiorly-account | `practical.ts` setup row, `ask` lists, integration statuses | partial | no duration stated (no measured data) | same | UNVERIFIED | Needs measured setup times from pilot |
| 07.12 | Disconnecting the marketplace preserves eligible standalone records, outstanding obligations and export | kiorly-clinic, kiorly-marketplace | clinic `kiorex-connect.logic.ts`, `marketplace-listing-eligibility.ts` (PAUSED) | partial | none | clinic connect-gate and eligibility unit tests exist; a full Clinic run in this slice did not complete | BUILT | Listing pauses and standalone operation continues; there is no single disconnect action that lists open obligations (commission settlements, deposits) and offers an export. Missing; needs Clinic + platform change |
| 07.13 | Software subscription distinguished from new-patient acquisition charge | kiorly-account, clinic | page copy; clinic `kiorex-import`/commission statements | partial | wording added in practical pricing row | copy test | UNVERIFIED | Billing separation in code not audited here |
| 07.14 | Five steps: mode, organisation, contact/location, licence/plan, preferences/consent | kiorly-account, marketplace | `form.ts` 5 steps; `lead-validation.ts` | verified | none | existing `lead.test.ts`, `leads.unit` | FIXTURE_TESTED | "plan" is not chosen in the join form; plan selection happens after verification |
| 07.15 | Branch by facility type and role | kiorly-account, marketplace | `lead-config.ts` TYPE_FIELDS, `applicant-questions.ts` | partial | none | existing | FIXTURE_TESTED | Facility type branches; role is a free-text field |
| 07.16 | Preserve selections and draft on interruption | kiorly-account, marketplace | public wizard had none; signed-in `applicant-portal` drafts autosave with version conflict | broken (public) -> verified | `draft.ts` + `form.ts`: choices restored to the same step, 3-day expiry, no contact data, licences, note or consent saved, "start again" button (PR #33) | `join-depth.test.ts` 4 draft tests passed; applicant-portal `applicant-portal.int.spec` existing | LOCAL_VERIFIED | Browser-level reload test not run (Playwright not run here) |
| 07.17 | Return and correction; documents needed and why | marketplace | `applicant-portal` resubmit, `provider-policy-advice.ts` | partial | none | existing integration | FIXTURE_TESTED | "why" text per document not audited |
| 07.18 | Multi-branch reuse | marketplace | `guided-onboarding.ts` `enterpriseApplicationDraft` | partial | none | existing unit | FIXTURE_TESTED | reuse of one document set across branches not verified |
| 07.19 | Duplicate review | marketplace | leads `duplicateOfId`; partner-onboarding `duplicates` AUTO step | verified | none | `leads.int`, `steps.unit` | FIXTURE_TESTED | none |
| 07.20 | Verification status, missing information, rejection, resubmission | marketplace | `applicant-portal.service.ts` statuses, `resubmit` | verified | none | `applicant-portal.int.spec` (existing) | FIXTURE_TESTED | none |
| 07.21 | Assisted onboarding | marketplace | `drafts/:id/assist-codes` | verified | none | existing | FIXTURE_TESTED | none |
| 07.22 | Deterministic checks automated; accountable approval for regulated credentials and disputed identity | marketplace | `steps.ts` AUTO vs HUMAN, two-person rule | verified | none | `steps.unit.spec` | FIXTURE_TESTED | none |
| 07.23 | Short demo inquiries without full registration | marketplace, kiorly-account | `Lead.intent`, `lead-validation.ts`, `demo-inquiry.ts` | missing -> verified | Additive migration; DEMO needs contact, phone, product, consent; licences refused; ops filter/badge/CSV (PR #91, #33, #35) | `leads.unit` 4 tests; `lead-demo-inquiry.int` 6 passed; `join-depth` 2 demo tests | LOCAL_VERIFIED | Site form must not go live before the platform migration is deployed (else 400); no deploy done |
| 07.24 | Distinguish inquiries, trial users, verified facilities, paid subscriptions | marketplace | `facility-stage.ts` | missing -> partial | Pure model + enforcement that a demo cannot enter onboarding (409 `DEMO_INQUIRY_NOT_CONVERTED`) | `facility-stage.unit` 5 passed; integration conversion test | FIXTURE_TESTED | Model only: nothing yet feeds it live TRIAL/PAID signals from Clinic subscriptions across products |
| 07.25 | Guided onboarding: specialty templates, first branch, staff invitation, calendar, service fees, synthetic first visit | kiorly-clinic | `clinical-templates-page.tsx`, Connect checklist (`kiorex-connect.logic.ts`: appointment types with fee, availability) | partial | none | `kiorex-connect.node.test.ts` exists; not confirmed in a completed run here | BUILT | No synthetic first visit found: missing. Needs Clinic change on main and kiorex (not done: slice rules prefer not touching Clinic) |
| 07.26 | Time to first useful action tracked | marketplace | `onboarding-kpis-core.ts` `timeToFirstValue` | verified | none | `onboarding-kpis-core.unit` | FIXTURE_TESTED | measured from activation to first booking only |
| 07.27 | Do not publish a facility until verified | marketplace, clinic | `canPublish`; clinic listing eligibility VERIFICATION blocker | verified | `facility-stage` states payment never verifies | unit tests (paid but unverified is not publishable) | FIXTURE_TESTED | none |
| 07.28 | Migration from Excel/CSV and legacy formats: sample templates, column mapping, Arabic encoding, preview, duplicates, row errors, reconciliation, rollback | marketplace | `onboarding-import/*` | verified | Added cross-organisation test | existing `onboarding-import.int`, `onboarding-lib.unit`; new `onboarding-import-tenants.int` 3 passed (windows-1256 Arabic, replay refused, rollback of one org leaves the other) | LOCAL_VERIFIED | Staff-run only (ops console, two-person approval); no self-service import by the facility |
| 07.29 | Export of imported/own data | marketplace | error CSV, assurance report | partial | none | existing | FIXTURE_TESTED | Reports export; no export of the facility's full data from this pipeline |
| 07.30 | Role-specific Arabic training, real support paths | n/a | none found | blocked | stated honestly on pages | n/a | UNVERIFIED | Needs business-owned content and named support channels |
| 07.31 | Respect tenant boundaries (import) | marketplace | batch `orgId`, idempotency keys carry batch id | verified | new test also checks patient/no-token cannot approve, commit or roll back | passed | LOCAL_VERIFIED | Ops sees all batches by design |

## Section 08: six products (one standalone, one connected, one exception, one recovery)

Each cell names the test that exercises the scenario and its result in the runs above. A row is verified only when the named test passed in this slice's run; otherwise it says what is missing.

| ID | Product | Standalone | Connected | Exception | Recovery | Status |
|---|---|---|---|---|---|---|
| 08.CL | Clinic (kiorly-clinic) | `connect gate` standalone clinic stays DRAFT, still operates (`kiorex-connect.node`) | `kiorex-connect.node`, `kx04-marketplace-booking.integration` | `cr10-no-show-guarantee`, `recall-queue.node` | `recall-queue.node` (missed follow-ups); a waiting list exists in the schema and the site claims it refills cancelled slots; no dedicated test of that refill was found, so it is UNVERIFIED | partial: code and tests exist; this slice's Clinic unit run did not complete, so UNVERIFIED here |
| 08.DE | Dental (kiorly-dental) | `modes.e2e` | `kiorex-connect.e2e`, `kiorly-pay-joint.e2e` | delayed lab (D08 lab readiness, `world-class-2.e2e`) | changed plan keeps history and accepted value (`integrity-v43.e2e`); instalments (`kiorly-pay.e2e`) | verified, FIXTURE_TESTED: dental-api 283 passed |
| 08.PH | Pharmacy (kiorly-pharmacy) | `e2e-standalone-offline.e2e` standalone | same file, INTEGRATED with Kiorly offline | `e26-stock-concurrency.e2e` (8 parallel sales of a 5-unit lot: exactly 5 succeed), `erx-p2-lifecycle` cancel/partial | `e2e-standalone-offline.e2e` replay exactly once after outage; `e32-bank-reconciliation` | partial: e2e FIXTURE_TESTED (630/631, one load-sensitive failure, passes alone); unit run incomplete |
| 08.LA | Laboratory (kiorly-lab) | e2e suite | `kiorex-connect-advice` tests | failure paths (`failure-paths.node`), critical results ack | `e39-outbox-claim`, `e17-result-duplicates` | verified, FIXTURE_TESTED: 601/601 e2e |
| 08.RA | Radiology (kiorly-radiology) | `ris.e2e` | `kiorex-connect` / acquisition tests | `equipment.e2e` downtime refuses bookings and lists affected ones | reassigning an open report (`ris.e2e`); revocation appears in `referrer-accounts.e2e`, `outside-uploads.e2e`, `passport-scan.e2e` (not individually confirmed as the revoked-image-access scenario) | verified, FIXTURE_TESTED (389 passed, 1 env failure, 45 skipped) |
| 08.NU | Nursing (clinic NURSE edition) | `kiorex-connect.node` nurse edition link to home visits | same | missed arrival, offline sync, scoped family update: code and a failure-path evidence script exist (`scripts/failure-path-evidence.mjs`); no test run here | not re-run here | partial; offline and family update UNVERIFIED |
| 08.PT | Physiotherapy mapping | n/a | n/a | n/a | n/a | resolved: `_docs/depth-master/decisions/D-physiotherapy-nursing-mapping.md`; Nursing page lists physiotherapists; no seventh product |
| 08.DB | Role dashboards, billed/collected/outstanding/refunded/estimated distinct | all | all | n/a | n/a | partial: site demo tabs separate collected and due (Clinic) and label example figures; per-role live dashboards not audited here |
| 08.AC | Access boundaries per product | tenant isolation sweeps in dental, pharmacy, lab, radiology (`tenant-isolation-sweep.e2e`) | | | | dental and radiology passed in this run; lab and pharmacy: see runs |
| 08.SP | Sales-page promises match verified behavior | kiorly-account `ask` lists, practical rows, and `site.test` ask-not-claimed guard | | | | verified for what the pages state; capabilities listed under `ask` are explicitly unconfirmed |

## T08, T11, T13

| Test | Status | Evidence |
|---|---|---|
| T08 separate synthetic tenants, branches, staff permissions | partial | Import: two organisations and role gates, `onboarding-import-tenants.int` passed. Per product: tenant isolation sweeps (dental, radiology passed here). Not covered by this slice: exports and jobs per role matrix across all UIs |
| T11 standalone -> connected -> disconnected, import replay and rollback | partial | Import replay refused, rollback independent per organisation: passed. Standalone operation with marketplace paused: clinic eligibility code and tests exist, not confirmed in a completed run here. Missing: a disconnect that reports open obligations and offers export, orphan-obligation check |
| T13 each sector's daily workflow, exception and recovery | partial | See section 08; sector runs above. Patient-facing state verification and role-specific screens were not exercised (no browser runs) |

## What only a human or another system can unblock
- Business-owned content: training offer, support hours, approved customer evidence, setup durations (rows 07.10, 07.11, 07.30).
- Deploying the marketplace migration before enabling the demo form against a hosted lead endpoint.
- A disconnect-with-obligations flow and a synthetic first visit in Clinic need a Clinic change on both `main` and `kiorex`.
- ClamAV daemon and browser tooling for the skipped radiology tests; free port 4491 for the dev-idp tests.
