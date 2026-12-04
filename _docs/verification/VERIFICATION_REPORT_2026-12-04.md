# Independent verification report (4 Dec 2026)

Scope: the work claimed since 3 Dec 2026 in the Kiorex and Kiorly repositories, checked against code, tests and GitHub CI. The verifier changed no product code. Method:

- Origin tips were read through `git archive` into a private scratch folder. The shared checkouts were not edited.
- Tests ran on PRIVATE databases on the local cluster (:5433). They were named `verify1204_*`, or per-run databases created by the repos' own harnesses. No shared database, kx-test, live Clinic or Dr Ahmed data was touched.
- Where feasible, a fix was proven red-then-green: the guard was removed in the scratch copy, the test was rerun, then the guard was restored.
- CI comes from `gh run list` / `gh api`, read around 13:00-13:30Z.
- Labels: **VERIFIED** (evidence reproduced), **PARTIAL** (part reproduced, or evidence weaker than claimed), **NOT VERIFIED** (not done, or not reproducible here), **FALSE** (the claim contradicts the evidence).

## Tips checked

The tips were read on 4 Dec 2026, about 13:10Z.

| Repo | Tip read |
|---|---|
| clinics-management | `main` d7f63581, `kiorex` bd3cfa45 |
| kiorex-platform | `main` 1142e595; 498b3994 landed during the check |
| kiorex-account | `main` 2b6231b; 57c0c1f landed during the check |
| kiorex-contracts | 203b065 |
| kiorex-pay-contract | b64dbd6 |
| kiorex-workspace | 86ee347 |
| kiorly-pharmacy | 0f110a8 |
| kiorly-lab | ae35183 |
| kiorly-radiology | fda0d0d |
| kiorly-dental | 1b2a606 |
| kiorly staff app | 606cc4c; 7abea51 later |

## Headline

- **Verified:**
  - All four money fixes I could reproduce are real and their tests fail without the fix:
    - the Clinic credit-repair race (e7452139);
    - the Pharmacy refund-to-credit fix (3b986d9);
    - the Pharmacy reconcile approve race (statement row lock);
    - the Lab E31 crash-safe refund (7f59faf).
  - The commerce-kernel 0.1.2 append-only price book is also verified red-then-green.
  - Nurse/Physio orgScope is verified in engines flagGate, in the Clinic and in contracts evaluateFlag parity. General clinics evaluate OFF; the test goes red when the guard is removed.
  - Kiorex reviews per-centre scoping (6b487ae9) is verified red-then-green. KVF always sends the centre header.
  - The reliability record is verified provider-only, never public, and launch-locked (14/14).
  - The safety greps are clean:
    - no tax-authority runtime code;
    - no licence claims in Passport tokens;
    - no eRx legal-validity claims;
    - live payments are off by default;
    - no real secrets or PHI in the new commits.
- **Not true or not proven:**
  0. **New defect, D-0:** every Kiorly Dental Kiorex-Connect write deadlocks the database at tip 1b2a606. That commit is the Cursor onboarding work, pushed with `[skip ci]` and not deployed. The Dental API test suite hangs on it.
  1. **kiorex-platform has never had a green GitHub CI run:** 134 failed, 1 cancelled, 0 passed since 23 Nov. Its code is nevertheless deployed on kx-test (platform 6265ad6 has no CI run).
  2. **The workspace `architecture` workflow has never passed** (72/72 failed). The current cause is about 67 new Clinic module-boundary imports from the Nurse/Physio/world-class wave. The handoff claims "ratchet green at the Clinic origin tip", and that is no longer true.
  3. **The Cursor onboarding work (kiorex-platform PR #2) was merged with no status checks.** It turned CI red in two ways:
     - an OpenAPI contract break;
     - the licence-advice route now answers **200** with `KX_WIRE_KYC_LICENCE` OFF, where ADR-023 says 403 FEATURE_DISABLED. Commit 498b3994 then rewrote that test to accept 200.
  4. **The Radiology E32 CONCURRENT test does not go red** with the lock and conflict guard removed (3 of 3 runs green). The commit claims it does. The money is still protected by database unique keys.
  5. **Dental E32 reconciliation is not built.**
  6. **A self-attested `verificationMode: PRODUCTION` in a partner's intake `readiness` drops the E09 risk advice** from MEDIUM/manual-review to LOW/no-manual-review. Approval remains human and two-person.

## 1. Claims table

| # | Claim (source) | Evidence I produced | Result | Notes |
|---|---|---|---|---|
| M1 | Clinic daily credit repair race fixed, one transaction per wallet with `FOR UPDATE` (e7452139; handoff section 7) | `cr05d-reconcile-race.integration.test.ts` on a private DB: 2/2 twice. With `credit-wallet.service.ts` and `credit-reconcile.service.ts` reverted to `e7452139^`, both tests fail ("balance equals the ledger after the repair"). `main` def69bfe has an identical credits tree. | VERIFIED | `main` and `kiorex` trees are identical except `.cursor/rules/update-agent-handoff.mdc` (main only). |
| M2 | Pharmacy refund-to-credit can no longer go negative or race (3b986d9) | `gate-d-financial-invariants.e2e` 6/6. With the fix hunk reverse-applied, D2/D4 fails. | VERIFIED | |
| M3 | Pharmacy reconcile: a change racing the approval never leaves an approved statement with an open line (a925df8, E32) | `e32-bank-reconciliation.e2e` 6/6. With `FOR UPDATE` removed from the statement lock, the race test fails 3 of 3. | VERIFIED | Pharmacy E32 has now landed, so the ENGINE_ADOPTION_GAPS row E32:P is stale. |
| M4 | commerce-kernel 0.1.1 / 0.1.2 fixes (price book append-only, config errors) | Kernel tests 19/19. With both `PRICE_NOT_AFTER_LATEST` guards removed, the append-only test fails. | VERIFIED (0.1.2) | The 0.1.1 config-error classification was not mutation-tested; its tests pass. |
| M5 | Lab E31 ledger: posting keys, crash-safe Kiorly Pay refunds (7f59faf) | `ledger-e31-posting`, `ledger-gate-d`, `ledger-invariants`, `reconciliation` e2e: 26/26. With the refund idempotency key removed, P3 (crash between refund and link update) fails. | VERIFIED | |
| M6 | Radiology E32 reconcile; "CONCURRENT ... Red with the lock and conflict guard removed" (ec65eb2) | `reconciliation.e2e` 3/3 and ledger suites 16/16. With `pg_advisory_xact_lock` and `on conflict do nothing` both removed, CONCURRENT stays **green 3 of 3**. | PARTIAL | The red-then-green claim did not reproduce: the test runs are effectively serial. Matching once is still guaranteed by `recon_matches` PK and unique keys, so no money defect was found. |
| M7 | Dental E32 reconcile | No reconcile code in kiorly-dental at 1b2a606. Dental has E31 Gate D ledger suites only. | NOT VERIFIED (not built) | Still an open REAL_GAP (dental-prod). |
| T1 | Nurse/Physio orgScope: general clinics evaluate OFF (Clinic, engines 0.13.1+, contracts parity) | Clinic `wc-org-scope.node.test.ts` 9/9. Engines `e06-flag-gate-orgscope` 2/2, with the parity test run against real kiorex-contracts fbc3b47. With the `inOrgScope` guard removed, both fail. The Clinic unit suite passes 2124/2127; the 1 failure was an unseeded-DB precondition and passes after seeding. | VERIFIED | The engines parity test pins contracts **1.57.0**. Org-scoped flags added after 1.57.0 are covered only by the Clinic test. In CI the parity test is skipped unless a contracts sibling is present. |
| T2 | Kiorex reviews per-centre scoping (6b487ae9) | `feedback.int` 8/8 and `reliability.int` 14/14 on a per-run private DB. With the `tenantOrgRef` branch removed, 1 test fails. KVF `reviews-client.ts` always sends `X-Kiorly-Org-Ref`. | VERIFIED | Without the header, a multi-centre registration still sees all its centres' reviews (opt-in by design). |
| T3 | Reliability record visible to the booked provider only, never public, launch-locked | `reliability.int` includes "no public exposure", "scope per provider" and "flags are launch-locked"; all pass. contracts `evaluateFlag` gives `kiorex.patient_reliability` as `no_snapshot_launch_locked`. | VERIFIED | |
| S1 | No tax-authority integration (ADR-011), including the onboarding work | grep over all tips: no ETA, ZATCA or FTA client in runtime source. Clinic FD-02, Pharmacy and Lab `no-tax-authority` tests pass. Nothing tax-related in `provider-onboarding.ts` or platform `partner-onboarding/`. | VERIFIED | Pre-existing leftover: Clinic `scripts/configure-apprunner-eta.sh` and the `ETA_*` block in `.env.example` (16 Nov) still describe ETA credentials. No runtime use. |
| S2 | No licence claims in Passport tokens (ADR-029) | kiorex-account `config/idp.json` `$forbiddenClaimsNote`, and the forbidden-claims test exists (`apps/dev-idp/test/flow.test.ts`). No token code adds a licence. The E09 Passport share is a scaffold returning `AWAITING_COUNSEL`. | VERIFIED | The Passport suite was not rerun here; CI test job 57c0c1f has 543/544, with 1 unrelated failure. |
| S3 | Clinical AI and dictation OFF | All `*.dictation` flags are launch-locked: `evaluateFlag` gives OFF. `kiorex.review_ai_moderation` also needs `REVIEW_AI_MODERATION=on` and a bound adapter (default no-op). | PARTIAL | `clinic.ai_scribe`, `ai_assistant`, `patients.voice_draft` and `kiorex.review_ai_moderation` are class AI **without** a launch-lock, so the catalogue code default evaluates them **ON** with no snapshot. The platform comment says "OFF". Effective behaviour depends on env and the AI provider being unconfigured. |
| S4 | Controlled drugs blocked | Clinic unit: 6 controlled-drug tests pass, 0 fail. eRx legal-validity tests pass. Handoff section 11 already records the known gap (free text not on any list). | VERIFIED (with the known gap) | |
| S5 | eRx never legally valid | Clinic "no eRx source file or locale string asserts legal validity" passes. A grep for `legallyValid: true` and similar over every product finds nothing. | VERIFIED | |
| S6 | Mock verification can never approve a real provider | Engines: `straightThroughEligible` is false unless `verificationMode === "PRODUCTION"`. Platform: approve is `@SuperAdminOnly`, two-person ("never the requester or the licence verifier"), and `verify_licence` is human. | PARTIAL | **D-3:** the intake's partner-supplied `readiness.verificationMode` is trusted by `adviceForConnection`. A self-declared `PRODUCTION` turns risk MEDIUM/forceManualReview into LOW/no manual review, which is stored in `readiness.providerPolicy` and shown to ops. Advice only; nothing auto-approves. |
| S7 | Live payments OFF | `KX_PAY_ORCHESTRATION === 'true'` is required; every `*.kiorly_pay` and `clinic.pay_collections` flag is launch-locked OFF; `STRIPE_ALLOW_LIVE` produces a warning. | VERIFIED (code defaults) | Environment values were not read (read-only rule). |
| S8 | No secrets or PHI in new commits | Custom scan of every line added since 3 Dec in 11 repos: AWS, private key, Stripe, JWT, GitHub and Google tokens, secret assignments, EG national ID, EG mobile, DB URL passwords. | VERIFIED (pattern scan) | Every hit is synthetic: `test-only-*` / `synthetic-*` secrets, AWS doc key `AKIAIOSFODNN7EXAMPLE`, 0100000xxxx phones, ID 29001011234xxx, a GS1 string. gitleaks is not installed locally; repo weekly scans exist. |
| S9 | Clinic `main` pushes carry `[skip ci]`; "caed2b6e didn't" (brief) | Every `main` commit since 3 Dec carries `[skip ci]` in its message. caed2b6e has it on body line 4, and GitHub honours the body. No push-triggered Deploy-to-AWS run since 3 Dec. | VERIFIED; the brief's caed2b6e concern is FALSE | |
| E1 | Engine adoption 143 → 13 real gaps (ENGINE_ADOPTION_GAPS) | Not regenerated. Spot check: E31:L, E32:P and E20/E32:R have since landed. | PARTIAL (stale) | The doc still lists them as gaps. Products also still carry local CSV/XLSX writers whose names differ from engine exports, so R12 cannot see them (section 5). |
| E2 | "Clinic architecture ratchet green at the Clinic origin tip" (handoff section 11, close-clinic 4734f19c) | `engine-architecture.test.ts` at Clinic bd3cfa45 fails: about 67 NEW module-boundary violations. Examples: nurse → clinical/instruments, home-visits/address-crypto, marketplace guards; marketplace → nurse dto; billing → billing-platform gateway. CI architecture is red on every run (72/72). | FALSE (now) | Owner: the wc-clinic-nurse-physio / close-clinic line of work. |
| P1 | Kiorly Pay score 85.5/100 (PAY_FINAL_STATUS_REPORT) | Self-assessed. Not re-scored. Code defaults OFF verified (S7). pay-contract tests 136/136 locally. | NOT VERIFIED (score) | pay-contract has **never run CI**: every commit is `[skip ci]`. |
| D1 | Live Clinic deployed at `ad3ee064` by run 47218454137 | GitHub: run 47218454137, Deploy to AWS, `workflow_dispatch`, success, 3 Dec 22:32Z, head ad3ee064. No later deploy run. | VERIFIED | |
| D2 | Live Clinic candidate 8e0454d6 prepared, not deployed | No deploy run after ad3ee064. The deploy-gate1 notes record the snapshot `pre-deploy-20261204-8e0454d6-0755` and a rollback image. | VERIFIED (not deployed) | |
| D3 | kx-test release ids and "deploy-all ships only CI-green SHAs" | 8 release-cited CI run ids checked by API: each exists, is green and matches the cited SHA (Pharmacy d7a62ce, 1e2c3cc, a925df8, 2e6623e, 0f110a8; Radiology f1e7f9b, bc4fa79; Dental 310c2ee). | PARTIAL | Platform 6265ad6 is on kx-test with **no CI run**, and platform has never been green. The 3-4 Dec releases exist only in session notes (`deploy-gate1-sync-report.md`). `infra/tofu/docs/DEPLOY_LOG.md` on origin/main stops at 1 Dec, although the handoff says "Releases: DEPLOY_LOG.md". |
| G-table | 10 gap-table rows marked FIXTURE_TESTED or LOCAL_E2E_TESTED | See section 6. | 9 VERIFIED, 1 PARTIAL | |

## 2. CI truth table

Read 4 Dec about 13:00-13:30Z: the latest run per workflow and branch.

| Repo / branch | Tip | Workflow → latest run | Result | Why |
|---|---|---|---|---|
| clinics-management `main` | d7f63581 | Deploy to AWS → ad3ee064 (3 Dec, dispatch) | success | Pushes since then are all `[skip ci]` by rule, so the tips have **no GitHub CI**. Local mirror here, all at `kiorex` bd3cfa45 on a private DB with the CI seed steps:<br>• unit 2124/2127: 1 failed only because the DB was unseeded, and it passes after seeding; 2 skipped;<br>• typecheck clean;<br>• full integration 1393/1396: 2 failed, 1 skipped. `com3-commission-parity` refused my DB name (its private-DB guard) and `mobile` entitlement hit a seeded-row interaction; both pass 19/19 on a fresh `test_*` DB;<br>• WC integration 50/50. |
| clinics-management `kiorex` | bd3cfa45 | none (CI is manual) | n/a | Same tree as `main`. |
| kiorex-platform `main` | 1142e595 (498b3994 running) | ci → 1142e595 | **failure** | 3 integration suites fail: `openapi-contract` (2 onboarding routes lack a 2xx body, PR #2), `wire-kyc-licence` (flag OFF returned 200, not 403, 55914cc8) and `release-cohort` (30 s timeout; it passes 6/6 locally, so this is a CI flake). Earlier today `inbound-inbox` and `survey` also failed. **0 green runs ever (134 failed).** 498b3994 fixes the OpenAPI and rewrites the licence test. |
| kiorex-account `main` | 57c0c1f | ci → 57c0c1f | failure | `test` job: 1/544 fails (`passport-ui/test/mfa-policy.test.tsx`, Arabic text not found). `browser` is now green: 57c0c1f fixed the Kiorly Home Lab handoff e2e that was red on 2b6231b. |
| kiorex-account `main` (earlier) | 2b6231b4 | ci | failure | `browser`: Kiorly Home Lab password-handoff e2e, 2 tests, a known red. |
| kiorex-contracts `main` | 203b065 | ci | success | 8a83eaa3 failed 20 s earlier, superseded. |
| kiorex-pay-contract `main` | b64dbd6 | ci, security-scan | **never run** | Every commit `[skip ci]`. Local: 136/136. |
| kiorex-workspace `main` | 86ee347 | architecture → e21e1ed8 | **failure** | Clinic module-boundary ratchet: about 67 new violations, reproduced locally. Never green (72/72). Later tips are `[skip ci]`. |
| kiorex-workspace `main` | | workspace e2e → b9ad1577 | failure | CI infrastructure: the Postgres service container failed to create (docker exit 125, port 5433). Not a test failure. |
| kiorly-pharmacy `main` | 0f110a8 | CI | success | |
| kiorly-lab `main` | ae35183 | CI | success | After 4 red runs earlier on 4 Dec. |
| kiorly-radiology `main` | fda0d0d | ci, checkout-integrity, kiorly-pay-compat | success x3 | |
| kiorly-dental `main` | 1b2a606 | none on the tip | **no CI** | Tip (Cursor, Mode B connect + E09) is `[skip ci]`, against handoff section 2 ("Dental pushes WITHOUT [skip ci]"). Last CI a6a2347a: success x3. The weekly security scan (4 Dec 01:39Z) failed on 1 semgrep finding. Local at 1b2a606: typecheck clean, domain 54/54, architecture 21/21 (+2 skips). The API suite **hangs** (defect D-0) after 235 passed and 0 failed. |
| kiorly staff app `main` | 7abea51 | CI | success | First green since 27 Nov. Red since 2 Dec because typecheck included the `e2e-web` Playwright specs without `@playwright/test` types; fixed by 3fd577a / 7abea51. Local: `wc-staff-logic` 32/32; `wc-staff-screens` 15/15 twice after 1 failure on a cold first run (flaky). |

## 3. Defects found, by severity

| Sev | Defect | Owner | Evidence |
|---|---|---|---|
| **HIGH (D-0)** | **Kiorly Dental Kiorex-Connect writes deadlock** (1b2a606, Cursor, pushed `[skip ci]`).<br>• **Where:** `apps/dental-api/src/kiorex-connect.ts`. `acceptTerms`, the payout label, licence-recorded and request (lines 118, 127, 133, 174) run inside a write `op` that holds `pg_advisory_xact_lock(cmd:<org>:<Idempotency-Key>)`. They then call `save(x.p, …, x.key)`, which is another `op` with the **same key** on a **new pooled transaction**.<br>• **Result:** that transaction waits on the lock the outer one holds, forever. Each click hangs the request and holds 2 of the 10 pool connections, so a few clicks exhaust the pool for the whole Dental API.<br>• **Not deployed:** kx-test runs Dental 8bfdbfd. | Cursor onboarding agent / dental-prod | The Dental API suite (`npm test` at 1b2a606) hung after `tenant-isolation-sweep.e2e`: 235 passed, 0 failed before the hang. `pg_stat_activity` showed one connection `idle in transaction` after `select value from config … limit 1` (the `load`) and one `active`, waiting on `Lock/advisory` at `pg_advisory_xact_lock`. Another session's run of the same file is stuck identically (database `kiorly_dental_test_5457_*`, 58 min). Radiology's connect code uses separate sequential transactions and is not affected (CI green). |
| HIGH | kiorex-platform has no green CI, ever. PR #1 (482996e6) and PR #2 (e99690ba, the Cursor onboarding) were merged with failing or no checks, and platform code is deployed to kx-test without CI. The handoff's "CI gates kx-test releases" is not true for the platform. | kiorex-platform owners (close-platform), Cursor onboarding agent, deploy-all | `gh api actions/runs`: 134 failure, 0 success; `gh pr view 2` shows no checks at merge |
| HIGH | The workspace architecture fitness test is red: about 67 new Clinic cross-module imports (Nurse/Physio WC wave). The handoff says it is green. | wc-clinic-nurse-physio / close-clinic | local `engine-architecture.test.ts` at bd3cfa45; CI e21e1ed8 |
| MEDIUM | The flag-OFF contract was changed: with `KX_WIRE_KYC_LICENCE` OFF, `POST .../licence-advice` answers 200 with a gate body instead of 403 FEATURE_DISABLED (ADR-023). 498b3994 changed the test to accept it. The provider layer is still not called. | Cursor onboarding (55914cc8), kiorex-platform | CI 1142e595; local `wire-kyc-licence.int` 1 fail |
| MEDIUM | E09 risk advice trusts the partner-supplied `readiness.verificationMode`, `riskSignals`, `duplicateScore` and `ocrConfidenceMin`. A self-declared `PRODUCTION` clears `FIXTURE_VERIFICATION` and forced manual review in the advice ops see. Approval stays human. | Cursor onboarding (kiorex-platform `partner-onboarding/provider-policy-advice.ts`, `partner-onboarding.service.ts:111`) | engine probe: FIXTURE gives MEDIUM, manual review true; PRODUCTION gives LOW, manual review false |
| MEDIUM | The Radiology E32 CONCURRENT test does not detect the race it claims to: it stays green with the lock and conflict guard removed. | wc-radiology / close-rad-dental | 3 of 3 green under mutation |
| MEDIUM | Dental E32 reconciliation is not built; a founder 3 Dec decision asked for money checks there. | dental-prod (wc-dental) | no reconcile code in kiorly-dental 1b2a606 |
| MEDIUM | Dental tip 1b2a606 and all of pay-contract have no CI: `[skip ci]` against the stated rule. | Cursor onboarding (Dental), pay-sdk | `gh run list` |
| LOW | AI-class flags without a launch-lock evaluate ON by catalogue default (`clinic.ai_scribe`, `ai_assistant`, `patients.voice_draft`, `kiorex.review_ai_moderation`). The comments say OFF; this relies on env and provider config. | kiorex-contracts / flag owners | `evaluateFlag(undefined, key)` gives `enabled:true, reason:default` |
| LOW | The 3-4 Dec kx-test releases are not recorded in `infra/tofu/docs/DEPLOY_LOG.md`, only in session notes. | deploy-all | origin/main DEPLOY_LOG ends 1 Dec |
| LOW | kiorex-account `mfa-policy` Arabic test is red (1/544). | kiorex-account | CI 57c0c1f |
| LOW | Staff app `wc-staff-screens` is flaky on a cold first run. | staff-app | local run |
| LOW | `ENGINE_ADOPTION_GAPS_2026-12-04.md` is stale: E31:L, E32:P and E20/E32:R have landed. | engine-trace | git log of each repo |
| LOW | Branch drift: `.cursor/rules/update-agent-handoff.mdc` is on Clinic `main` only, not `kiorex`. | Cursor | `git diff origin/main origin/kiorex` |
| LOW | Dental weekly security scan: 1 open semgrep finding. | dental-prod | run 47245319669 |
| LOW | Clinic integration test isolation: `mobile.integration` "entitlement by plan" fails after the WC suite has run on the same DB (`demo_t_*` tenant row not found), and passes on a fresh seeded DB. | Clinic | local full run |
| INFO | The Clinic unit test `cl02-rx-safety` needs a seeded DB (fails on an empty private DB). The integration test `com3-commission-parity` refuses DB names outside `gap_*`, `e2e_*` and `test_*` (intentional guard). | Clinic | local |
| INFO (pre-existing) | Clinic `scripts/configure-apprunner-eta.sh` and the `.env.example` `ETA_*` block are leftovers from 16 Nov. Pharmacy commits a build folder `apps/api/dist-reg` (1131 files, 28 Nov). | Clinic, Pharmacy | git |

## 4. Founder-rule contradictions

- **Rule 8 / handoff "deploy finished units early ... a complete, green unit":** kiorex-platform has never been green in CI, yet it is deployed on kx-test (6265ad6 had no CI run). Other products' releases do cite green CI.
- **ADR-023 (OFF returns 403 FEATURE_DISABLED):** the licence-advice route now returns 200 when its wiring flag is OFF. Nothing is approved and no provider is called, but the documented flag-off contract changed, and the test was edited to match.
- **Rule 11 (shared first):** local CSV/XLSX writers remain although `@kiorex/engines` ships `csvWriter`/`xlsxWriter` (section 5).
- **Section 2 rule "Dental and kiorex-platform push WITHOUT [skip ci]":** Dental 1b2a606 was pushed with `[skip ci]`.
- **"Every Clinic change goes to both branches":** one rule file is on `main` only (cosmetic).
- **Rules 1, 5 and 15:** no contradiction found for tax authority, eRx legal validity, controlled drugs or patient ratings. Rule 2 (mock never approves) holds for approval; advice can be skewed (D-3).

## 5. Shared-first duplicates the traceability check may miss

R12 matches only functions named exactly like engine exports. These local copies use other names:

| Product | File | Local code | Shared equivalent |
|---|---|---|---|
| Clinic | `apps/api/src/exports/tenant-export.service.ts`, `apps/api/src/onboarding/imports/import-parse.ts` | `toCsv`, `csvEscape` (twice) | engines `csvWriter` |
| Pharmacy | `apps/api/src/modules/reports/reports.service.ts` | `toCsv` | `csvWriter` was extracted from it; Pharmacy uses `csvWriter` elsewhere but keeps this copy |
| Lab | `apps/api/src/modules/catalogue/bulk/xlsx.ts` | `writeXlsx` | engines `xlsxWriter` |
| Lab | `apps/api/src/modules/business/exports.service.ts` | `csvCell` | `csvWriter` |
| kiorex-platform | `apps/api/src/leads/lead-csv.ts` | `toCsv`, `csvCell` | `csvWriter` |
| kiorex-platform | `apps/api/src/finance-documents/finance-documents.ts` | `csvCell` | `csvWriter` |

Insurance, forms, credentials, dataProtection and feedback are imported from the shared engines by Clinic, Pharmacy, Radiology and Dental (import counts checked). Lab imports `insuranceCore`, `forms` and `reconcile`.

## 6. Evidence-label spot check (10 gap-table rows)

| Row / session | Label | Named evidence | Rerun here | Result |
|---|---|---|---|---|
| S06 wc-engines (insuranceCore) | FIXTURE_TESTED | `platform/test/vertical-engines.test.ts` | pass; selection 78/78 (+2 skips) | VERIFIED |
| S07 wc-engines (followupReminders) | FIXTURE_TESTED | same file | pass | VERIFIED |
| S06 wc-pharmacy (insurance) | FIXTURE_TESTED | `wc-insurance.e2e` 11/11 | 11/11 | VERIFIED |
| S01 wc-radiology (holds) | FIXTURE_TESTED | holds e2e | `holds.e2e` 3/3 | VERIFIED |
| S01 wc-kvf (scheduling) | FIXTURE_TESTED | KVF tests | KVF 66/66 | VERIFIED |
| S01 wc-clinic-nurse-physio (/vertical/v1 holds) | FIXTURE_TESTED | integration on a private DB | `wc-*.integration` 50/50 (after the CI seed steps) | VERIFIED |
| S03 wc-clinic-nurse-physio (forms) | FIXTURE_TESTED | `wc-forms.integration` | included in the 50/50 | VERIFIED |
| S13 wc-staff-app (field mode) | FIXTURE_TESTED | `wc-staff-logic` 32, `wc-staff-screens` 15 | 32/32; 15/15 (1 flaky fail on first run) | VERIFIED |
| S04 wc-dental (pay-by-link) | FIXTURE_TESTED | `test/pay-links.e2e.test.ts` | both tests pass (the Dental API run reached 235 passed, 0 failed before it hung; see D-0) | VERIFIED |
| S01 wc-patient | LOCAL_E2E_TESTED | commits only; "Mock vertical products by default (`VERTICALS_MODE=mock`)" | not rerun | PARTIAL: the label is stronger than the evidence. A run against mocked products is FIXTURE_TESTED, not LOCAL_E2E_TESTED. |

## 7. Deployed state (read-only)

- **Live Clinic:** `ad3ee064`, deployed by GitHub run 47218454137 (success, 3 Dec 22:32Z). No later deploy run exists. The candidate `8e0454d6`, which carries the credit-race fix, is prepared and NOT deployed; the founder's approval is pending in the deploy-all session.
- **kx-test:** the last releases cited in the deploy-all notes are:
  - Pharmacy 0f110a8 (20261204T122657Z-4f321c7e);
  - Radiology fda0d0d (20261204T121323Z-46ca37a6);
  - Dental 8bfdbfd (20261204T081231Z-47acc2a5);
  - platform 6265ad6;
  - Passport f1803e08.

  The product CI run ids match green runs at the cited SHAs. Platform 6265ad6 has no CI run. Live hosts were not touched, so running state is as recorded, not observed.

## 8. How to rerun

```bash
# money (Clinic): private DB, migrate deploy, then
node --import tsx --test src/credits/cr05d-reconcile-race.integration.test.ts
# Pharmacy:
TEST_DATABASE_URL=... node scripts/run-e2e.mjs test/gate-d-financial-invariants.e2e.test.ts test/e32-bank-reconciliation.e2e.test.ts
# Lab:
NODE_ENV=test TEST_DATABASE_URL=... node --require @swc-node/register --test test/ledger-e31-posting.e2e.test.ts
# engines and kernel:
cd platform && node --test test/e06-flag-gate-orgscope.test.ts ../kiorly-commerce-kernel/test/*.test.ts
# workspace architecture red:
cd platform && node --test test/engine-architecture.test.ts   # needs the clinics-management sibling at its tip
```

Mutation checks: revert the named guard in a scratch copy, rerun, then restore. They are listed per row in section 1.
