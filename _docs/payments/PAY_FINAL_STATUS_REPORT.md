# Kiorly Pay final status report and maturity assessment

Mandate section 42, items 1 (executive assessment) and 36 (final status report), and section 45 (final maturity assessment). Part of the set indexed in [`README.md`](README.md). Written on 4 December 2026, after the coordinator reported that all workstreams (WS1 to WS7) were done. **Rescored twice the same day**: after four engineering fixes in kiorex-platform (section 2.1), 81 became 83.5; after threat 5 across all products, the alerts on kx-test and the DR drill (section 2.2), 83.5 became 85.5.

**Evidence baseline.**
- Final cross-product run `xp-2026-12-03T22-14-40-076Z` (workspace `d16f9d9`): 222/222 passed, security 31/31, Kiorly Pay block xp-20 to xp-28 30/30.
- Origin tips in that run: Clinic `33ad1030`, kiorex-platform `fe8ef6aa`, Pharmacy `8d94a2a2`, Lab `8ccbffb3`, Radiology and Dental `ad3a1b24`. Every commit cited below was checked to be on its origin branch on 4 Dec.
- Live status, owners and per-step test counts: [`PAY_PROGRAMME_TRACKER.md`](PAY_PROGRAMME_TRACKER.md). The tracker wins if this report and it differ.

**Labels.** Labels follow the tracker: VERIFIED_IMPLEMENTED, FIXTURE_TESTED, SIMULATED, BLOCKED_EXTERNAL, NOT_IMPLEMENTED, UNSUPPORTED.

**No result in this report is SANDBOX_VERIFIED or PRODUCTION_VERIFIED.** No real payment provider has been called, in sandbox or live. Every payment result comes from the synthetic provider `kxref` (SIMULATED), or from fixtures taken from provider documentation (FIXTURE_TESTED). Architecture maturity does not imply commercial or regulatory approval.

## 1. Executive assessment

| Question | Answer |
|---|---|
| Is there one payment execution architecture? | Yes. Kiorly Pay in kiorex-platform is the only place that talks to providers. Vendor wire code lives only in `@kiorex/pay-contract` `/psp-vendors`. All five products (Clinic with Nurse, Pharmacy, Lab, Radiology, Dental) are product API clients behind flags that default to off. |
| Can a provider be added, switched, drained or disabled without touching products? | Yes, proven SIMULATED (scenarios A, B, C, I; cross-product xp-27). A new provider still needs an adapter and a core deploy, never a product change. |
| Is the money safe? | Within what can be tested without a provider: the ledger is append-only and balanced per currency, unknown outcomes never fail over, refunds are capped under concurrency, and events are delivered once (scenarios F and H, xp-26, xp-28; G16 on a private database). |
| Can it take a real payment today? | **No.** No provider account exists. Production activation fails closed and Gate D stays open. |
| What decides when it can? | Provider accounts (founder), counsel's funds-flow approval (Gate D), company registration and the PCI requirement. Engineering is not the blocker for a first sandbox run. |

**Scores:**

| Measure | Result |
|---|---|
| Architecture maturity | **86.0 / 100** (81 when first written, 83.5 after section 2.1). The target of 95 is not met. Section 2 explains each deduction; section 2.3 lists what blocks 100 |
| Sandbox readiness | **Ready to start, not verified.** 0 of 3 Egypt providers SANDBOX_VERIFIED. Blocked only on provider accounts |
| Production readiness | **Not ready.** 0 of 10 activation preconditions met. Activation fails closed, as designed |

## 2. Maturity assessment (mandate section 45)

Each area is scored on built and tested evidence only. Points are taken off for anything that is only declared, only simulated where a real check is possible, or missing.

| Area | Weight | Score | Evidence | Why not full marks |
|---|---|---|---|---|
| Provider independence | 15 | 13 | 26 capability ports and manifests in pay-contract 1.0.0 (`a6f04f4`, 133 tests), now 1.3.0 (`e20932a`). Platform vendor code re-exports `/psp-vendors` (`d426fa5b`). Products are clients only: Clinic `14e597a0` (own Paymob/Fawry code removed), Pharmacy `f298a88`, Lab `46e6b99`, Radiology/Dental `0b2a9a6`. G1, G2, G7 closed in code | In real mode, Clinic SaaS renewals still use the legacy card charge until a provider token charge is verified (`KIORLY_PAY_TOKEN_CHARGE` off). The legacy deposit path and the Clinic's mock `paymob.gateway.ts` remain until cutover |
| Plug-and-play | 15 | 13 | Scenario A PASS (`test/pay-scenarios.int.spec.ts`): synthetic provider added by adapter and approved configuration only. Contract kit 33 checks with negative tests; scaffold generator `kiorly-pay-scaffold`. Second Egypt adapter Kashier added without product change (`0211f0d1`, FIXTURE_TESTED against the documentation test vector) | No provider has passed the kit in SANDBOX mode. Kashier status inquiry is declared unsupported. Capabilities an adapter lacks still need code |
| Configuration-driven | 15 | 14 | Control plane `PAY_CONTROL_PLANE`: maker-checker, dry run, last-known-good, rollback, kill switch with second-person lift (`485de343`). Scenarios B, G, I PASS; xp-20 (second super admin with MFA step-up over HTTP); xp-27 (drain mid-run by an approved version). Apple Pay and Google Pay by configuration (`bf1224ac`). Issuer, tax registration and VAT from configuration as in force at issue (G22, `7585c901`) | Fees, refund windows, capture and 3-D Secure policies have no values yet (D08, D09). They are correctly null, but an unset production configuration has not been exercised end to end |
| Multi-country | 10 | 8 | Scenario D PASS: a synthetic country added by configuration, with KWD three-decimal amounts in integer minor units and the ledger per currency. ISO 4217 exponents 0, 2, 3 and 4 in pay-contract. Country profiles and legal entities per country | Only Egypt has adapters. Saudi Arabia has none, and the UAE only a Stripe manifest (G18, G19). Gulf methods exist only in the catalogue |
| Financial integrity | 10 | 9 | G16 append-only ledger by database triggers, VERIFIED_IMPLEMENTED (`test/pay-ledger-immutable.int.spec.ts`). Scenario H; xp-28 across every product (balanced per currency, captured once, refunds bounded, mirrors equal). Concurrency defects found red and fixed: 5 parallel refunds give 2 accepted; the Clinic SaaS refund lock (6 connections, `33ad1030`); one event sequence per payment (`518c0ed3`); a payout failure releases its commission netting (`9b258c6a`) | Real payouts, settlement files and dispute notices are SIMULATED or manual (G3, G8, D10, D11, D13) |
| Scalability and resilience | 10 | 8 | Load test (in-process, SIMULATED): 219 payments/s at stress, create p95 412 ms, 0 errors, 0 duplicate attempts, ledger balanced (`PAY_LOAD_RESULTS_2026-12-03.md`). Durable webhook inbox with dead-letter queue and authorised replay. Scenario F and xp-26: timeout is UNKNOWN and never failed over. DR drill on kx-test (DEPLOYED, synthetic data, [`PAY_DR_DRILL_2026-12-04.md`](PAY_DR_DRILL_2026-12-04.md)): restore to a usable database in 37 s, ledger balanced (EGP debit = credit, 0 unbalanced transactions, 0 orphans), 103 migrations applied, 712 indexes checked; the daily DLM snapshots now run (first `snap-0acfb76a`, 02:41 UTC) | Load not run on deployed infrastructure (deferred by the founder until a provider sandbox exists). RPO and RTO are not approved (D26). kx-test RPO is about 24 h against a 15-minute payment target; pilot and production need WAL archiving or point-in-time recovery. The IaC root-cause fix for the snapshot tag (`1845204a`) is not applied. Provider latency and availability are unmeasured |
| Security and compliance | 10 | 8.5 | Cloud-neutral secret store with strict references (`47203bba`, `9a8582c7`); scenario J1 to J6 PASS. Pilot and production refuse real mode without a bound store (`9facb911`). Two-person real-mode approval. Product-key HMAC, signed callbacks, MFA step-up on governance. Security suite 31/31. Threat model (25 threats), PCI readiness pack. ADR-011 guards kept | Threat 6 is enforced: port and wire allow-lists on every adapter, checked in CI (`3cb53efe`). Threat 5 is closed in every product (section 2.2): strict CSP with hashed scripts and the `PAY_REDIRECT_HOSTS` allow-list. Weekly gitleaks, semgrep and npm audit scans run in 8 repos (workspace `40e5cb15`). **5 Dec scan fixes (section 2.4):** `cross-spawn` pinned to 7.1.2 in platform/Clinic/Pharmacy/Lab (`npm audit --audit-level=high` clean of that critical); Radiology AES-GCM decrypt passes `{ authTagLength: 16 }` (+ truncated-blob refusal); platform refuses `sslmode=no-verify` in production-class envs. Still open for the 0.5: reviewed gitleaks baseline (historical fixture triage done, baseline not committed). SAQ or ROC not determined (D22). IaC not applied |
| Multi-tenant | 5 | 5 | Scenario E: two merchants, two accounts, separate secret references; cross-tenant and cross-product reads give 404 or 403. Saved methods are bound to their merchant (`c4f93d02`) and patient methods to a Passport grant (`c8d4e576`). Partner scoping on documents (G22 integration test) | Full marks since the rescore. Merchant choice is offered (`3cb53efe`, `test/pay-threat6-merchant-choice.int.spec.ts`): `methods` lists the organisation's own merchants with their methods and the one selected. A control-plane rule (`merchantSelection`) or `isDefault` picks one; otherwise the 422 carries the choices. Another organisation's merchant is never shown. Showing the choice in the Clinic UI is product work (section 5.4) |
| Operational management | 5 | 4.5 | Payment Control Center: every panel on a WS2 API; run on the real stack (real API, private Postgres, pay-core fixtures, SIMULATED provider; `0159fdec`), Playwright with axe 48/48 in EN and AR including maker-checker, emergency stop with step-up and credential status. Metrics emitters (WS2), 24 metrics, 19 alerts and 4 dashboards as code. Incident, rotation and DR runbooks | Since the rescore, the console has run on the real API with a private database (`0159fdec`). Payment alerts are live on kx-test (DEPLOYED, workspace `dccc89a4`): 8 CloudWatch alarms in OK, a dashboard, and a publisher reading the token-protected `GET /api/v1/pay/metrics.prom` (kiorex-platform `6265ad6f`) every minute. Still open: the console has not run on deployed infrastructure or with a real provider. The alert topic has 0 subscribers, so no one is paged yet (named owners, D26). The API refuses finance access to disputes, settlements and reconciliation runs (OpsOnly; decision open). `kiorly_finance` access is undecided (D32) |
| Testing and production readiness | 5 | 2.5 | Unit, integration on private databases, contract kit, fixtures, scenarios A to J, load, and the cross-product E2E (222/222). Defects the suites found were fixed by their owners before the final run | No real sandbox test has run, and the isolated sandbox pipeline (G14) cannot run until secret references resolve. Production readiness evidence is nil |
| **Total** | **100** | **85.5** | | |

**Result: 85.5 / 100 against a target of 95** (81 when first written, 83.5 after the first rescore).

### 2.1 Rescore after the four engineering fixes (4 Dec)

WS7 checked each fix against the code at kiorex-platform `origin/main` `457b0a93`. The API unit suite passed there: 210/210 suites, 2380 tests, 3 skipped.

| Fix | Commit | What the code does | What WS7 ran or checked | Score change |
|---|---|---|---|---|
| Threat 6: no medical data to a provider | `3cb53efe` | `pay/provider-bound.ts`. Each operation has an allow-list of opaque references, amounts, currencies and enumerated codes; any other field or value is refused (PROVIDER_FIELD_NOT_ALLOWED) before adapter code runs. Both adapter factories wrap every adapter (`psp.ts`, `orchestration/adapter-registry.ts`). Each vendor also has a wire allow-list with fixed texts. In CI, every adapter is driven with clinical text planted in its inputs, and an adapter without wire fixtures fails the test | Read the code. `provider-bound.unit.spec.ts` passed in the unit run. `test/pay-threat6-merchant-choice.int.spec.ts` passed 4/4 on a private Postgres | Security +0.5 |
| Merchant choice instead of a bare 422 | `3cb53efe` (workspace `fd9d968`) | `merchantSelection` rules: default merchant, preferred operating model, or require a choice. Each merchant has `isDefault` and a bilingual `displayName`. When a choice is needed, the answer lists the organisation's own active merchants with their methods. Another organisation's merchant is never listed | Read the code. `merchant-selection.unit.spec.ts` passed in the unit run. The integration test above passed 4/4 | Multi-tenant +0.5 |
| Control Center on a real API and database | `0159fdec` (workspace `9043155`) | `apps/ops/e2e/pay-control-real.spec.ts` runs against the real kiorex-platform API built from the checkout, on its own migrated Postgres. Orchestration runs in SIMULATED mode with WS2 fixtures. A local issuer signs real RS256 tokens in place of Passport | Read the code. The 48/48 Playwright with axe result is reported by the coordinator and WS6; **WS7 did not rerun it** | Operational +1 |
| Threat 5: checkout script integrity | `4c779a90` | `apps/web/scripts/csp.mjs` writes a strict CSP into every document at build time. Scripts may come only from the same origin or match the sha256 of an inline script. There is no `unsafe-inline` or `unsafe-eval`, and inline handlers are refused. A build check and a browser test enforce it | Read the code. `src/test/csp.test.ts` passed 4/4. It covers **the Kiorex patient web app only**. Still open: the redirect host allow-list and `e2e/csp` in CI | Security +0.5 (partial) |

WS7 did not check the kx-test redeploy. Nothing in this rescore is SANDBOX_VERIFIED.

### 2.2 Second rescore: threat 5, scans, alerts, DR drill (4 Dec)

WS7 checked each claim against the code on each repository's origin branch and against the kx-test records. WS7 has no read access to the kx-test AWS account (blocked by an organisation policy), so the kx-test items rest on the WS4 records, not on a WS7 check.

| Item | Commits | What WS7 ran or checked | Score change |
|---|---|---|---|
| Threat 5 in every product: strict CSP with hashed scripts, and checkout redirects only to `PAY_REDIRECT_HOSTS` or the configured pay hosts (https only, strict in production) | Clinic `c0d86beb` (main) and `440eadb3` (kiorex); Pharmacy `6419551`; Lab `6418f26`; Radiology and Dental `c4a8e24`; Kiorex `4c779a90`, `9cbcaab0` | All on their origin branches. WS7 ran the allow-list tests from origin: Clinic 3/3, Pharmacy 3/3, Lab 3/3, Clinic safe-checkout 2/2, platform `pay-redirect-allowlist.unit.spec.ts` 3/3. The `e2e/csp` step is in GitHub CI for Pharmacy, Lab and Kiorex (no green run of it yet, the commits were `[skip ci]`), and in the `checkout-integrity` workflow for Radiology and Dental (Dental green, Radiology green on `666554c6`). For the Clinic it runs in the local CI gate (`scripts/ci-test-local.sh`), not in GitHub Actions | Security +0.5 (threat 5 complete) |
| Weekly secret and code scans | workspace `40e5cb15`; `security-scan.yml` in 8 repos | `security-scan.yml` is on origin in the workspace, kiorex-platform, pay-contract, Clinic, Pharmacy, Lab, Radiology and Dental (Mondays 03:23 UTC). Not in kiorex-account, kiorly (staff app), kiorex-contracts or kiorex-erx-core. The first run was red in 7 of 8 repos, and on 4 Dec the real findings were still unfixed in origin (see the security row) | none: the 0.5 stays open until the scans pass |
| Payment alerts live on kx-test | kiorex-platform `6265ad6f`; workspace `dccc89a4` | The route and the record are on origin. 8 alarms OK, publisher `http=200`, SNS topic with 0 subscribers (WS4 record; not checked by WS7) | Operational +0.5 |
| DR drill | workspace `bcb174f`, `dccc89a4`; `PAY_DR_DRILL_2026-12-04.md` | Record read: RTO 37 s, ledger balanced, cleanup proven, DLM snapshot proof. RPO about 24 h on kx-test | Scalability +1 |

Not scored: the kx-test load test (deferred by the founder until a provider sandbox exists), retiring the legacy paths, and the sandbox CI job (both blocked on a provider sandbox). Nothing in this rescore is SANDBOX_VERIFIED.

### 2.4 Scan findings closed (5 Dec 2026)

Agent-fixable first-run findings from the weekly security scans (WS4 triage). No PSP flags enabled; secrets remain references only. Score not rescored here (gitleaks baseline still open).

| Finding | Repos / files | Fix | Evidence |
|---|---|---|---|
| `cross-spawn` 7.0.6 (GHSA-ghv9-86vm-4v8m, critical) | kiorex-platform `0ca27311`, Clinic `70e436b0`, Pharmacy `50122ba`, Lab `bcaad63` | Root `overrides.cross-spawn: 7.1.2` + lockfile refresh | `npm audit --audit-level=high` exit 0 in each repo (critical cleared; remaining issues are low/moderate `minimatch` via `@nestjs/cli`, below the workflow threshold) |
| AES-GCM decrypt without `authTagLength` | Radiology `539f143` (`secrets.ts`, `queue.ts`, `kiorex-connect.ts`) | `{ authTagLength: 16 }` + minimum-length / truncated-tag refusal | `node --test --test-name-pattern='secret store'` 1/1; edge-gateway 7/7; truncated queue record refused |
| `sslmode=no-verify` in production-class | Platform `0ca27311` (`client-factory.ts`, `docker-entrypoint.mjs`) | Refuse `no-verify` when `SECRET_ENVIRONMENT` is `pilot`/`prod` or unset with `NODE_ENV=production`; entrypoint builds `verify-full` + CA in production-class | `client-factory.unit.spec.ts` 11/11 |

Still open (not agent-closed without an explicit baseline decision): commit a reviewed gitleaks `--baseline-path` for historical fixture hits (WS4 triage already classified them as non-production). Semgrep false positives (CORS allow-lists, dummy bcrypt, tofu placeholders) unchanged.


### 2.5 Rescore: gitleaks baseline (5 Dec evening)

Reviewed baselines committed across Pay scan repos (historical fixtures only; weekly job fails on new leaks). Security and compliance **+0.5**. Architecture maturity **86.0 / 100**. Remaining to 95: still external-dominated (sandboxes, Gate D, Gulf, SAQ, alert subscribers). Engineering left that is not sandbox-blocked: none of the prior 0.5 scan item; legacy retirement + sandbox CI + kx-test load still wait on a provider sandbox / founder deferral.

### 2.3 What blocks 100

14.5 points are still missing: **11.5 need someone outside engineering and 3 are engineering work.** Of those 3, only 0.5 (the scan findings) can be done today; the other 2.5 wait on a provider sandbox.

| Area | Points missing | External (owner) | Engineering |
|---|---|---|---|
| Provider independence | 2 | 1: a provider token API, so real-mode Clinic renewals stop using the legacy card charge (D18, provider) | 1: retire the legacy paths after cutover (migration S6). **Blocked** on the first sandbox runs |
| Plug-and-play | 2 | 2: a provider passes the contract kit in SANDBOX mode (D02-D04, founder and provider) | none |
| Configuration-driven | 1 | 1: production fees and policies set and exercised end to end (D08, D09, finance) | none |
| Multi-country | 2 | 2: a Gulf acquirer and local methods (D21, founder and provider) | none |
| Financial integrity | 1 | 1: real payouts, settlement files and dispute notices (D10, D11, D13, provider and bank) | none |
| Scalability and resilience | 2 | 1: approve RPO and RTO (D26, founder) | 1: a load test on kx-test. **Deferred** by the founder until a sandbox exists |
| Security and compliance | 1.5 | 1: SAQ or ROC in writing, and IaC applied (D22, D25, founder and acquirer) | 0.5: ~~`cross-spawn` / Radiology GCM / platform `no-verify`~~ DONE 5 Dec (section 2.4). Left: reviewed gitleaks baseline so the weekly gitleaks job goes green |
| Operational management | 0.5 | 0.5: named alert owners subscribed to the topic, and the finance access decisions (D26, D32, founder) | none |
| Testing and production readiness | 2.5 | 2: real sandbox runs (the same dependency as plug-and-play) | 0.5: switch on the isolated sandbox CI job (G14). **Blocked** on a sandbox |
| **Total** | **14.5** | **11.5** | **3** |

With all the engineering done the score would be 88.5. It cannot go higher until the external items move.

## 3. Readiness verdicts

### 3.1 Architecture maturity: 85.5 / 100 (section 2)

The design meets the mandate's structure:
- one execution architecture;
- products as clients;
- governed configuration;
- an append-only ledger;
- fail-closed activation;
- cloud portability.

Each of these is proven SIMULATED or FIXTURE_TESTED. That proof does not cover how any real provider behaves.

### 3.2 Sandbox readiness: ready to start, not verified

| Prerequisite | State |
|---|---|
| Contract kit runs in SANDBOX mode when references resolve (`@kiorex/pay-contract/testkit`) | Built |
| Secret containers and reference catalogue (`PSP_SECRETS`, `infra/tofu/modules/payment_secrets`) | Built and validated; not applied |
| Webhook routes `POST /api/v1/pay/webhooks/{psp}` and the inbox | Built |
| Control-plane provider account with environment SANDBOX and lifecycle | Built |
| Paymob sandbox account (D02) | **Missing** (founder, provider) |
| FawryPay staging account (D03) | **Missing** (founder, provider) |
| Kashier test account (D04). Self-serve; the founder can open it today | **Missing** (founder) |
| Providers SANDBOX_VERIFIED | **0 of 3** |

Verdict: engineering can start a sandbox run on the day an account's test values are placed in the `test` store. Steps are in [`PAY_SANDBOX_AND_ACTIVATION.md`](PAY_SANDBOX_AND_ACTIVATION.md) section 3. The shortest path is Kashier, whose test mode is self-serve.

### 3.3 Production readiness: not ready (fails closed)

The activation preconditions from [`PAY_SANDBOX_AND_ACTIVATION.md`](PAY_SANDBOX_AND_ACTIVATION.md) section 4:

| # | Precondition | Met? | Owner |
|---|---|---|---|
| P1 | Company registration and a production provider account | No | Founder, provider |
| P2 | Counsel approval of funds flow and licensing (Gate D) | No | Counsel |
| P3 | Production secrets in a bound store (Huawei CSMS for Egypt) | No: IaC not applied; region and endpoint unverified | Founder |
| P4 | LIVE provider account configuration (merchant ids, fees, policies) | No | Founder, finance |
| P5 | Capability layers through `sandboxVerified` and `productionApproved` | No | Engineering after P1 to P4 |
| P6 | Lifecycle CERTIFIED then APPROVED | No | Ops (maker-checker) |
| P7 | Two-person real-mode approval (`INTEGRATION_MODES`) | No | Founder and a second super admin |
| P8 | Smoke payment and refund, reconciled | No | Ops |
| P9 | Canary routing rule, then ACTIVE | No | Ops |
| P10 | Market flag, then product flags per organisation (after D33) | No | Founder |

**0 of 10 met.** Every control that stops an early go-live is built and tested:
- pilot and production refuse real mode without a bound store;
- LIVE without certification is refused (scenario G);
- real mode needs two-person approval;
- every product flag defaults to off, and the Clinic and Pharmacy flags are also launch-locked.

## 4. Definition of done (mandate section 44)

| Criterion | State |
|---|---|
| One authoritative execution architecture; duplicates removed or migrated | Met in code (G1, G2). Legacy paths stay until cutover (migration S6) |
| Products do not execute provider operations | Met behind flags. Real-mode Clinic renewal is the one exception until D18 |
| Existing capabilities still work | Met: flags off keep previous paths; product suites green; cross-product 222/222 |
| New providers without touching unrelated products | Met, SIMULATED (A); Kashier FIXTURE_TESTED |
| Providers enabled or disabled by approved configuration; history serviceable | Met, SIMULATED (B, C, I, xp-27) |
| Country expansion by configuration for supported capabilities | Met, SIMULATED (D) |
| Merchant-specific configuration; tenant and legal-entity isolation | Met, SIMULATED (E); G22 per legal entity |
| Ledger invariants verified | Met: G16 VERIFIED_IMPLEMENTED; H, xp-28 |
| Unknown outcomes cannot cause unsafe failover | Met, SIMULATED (F, xp-26) |
| Provider lifecycle; configuration governance | Met (lifecycle, maker-checker, kill switch) |
| Payment Control Center operational | Met, SIMULATED: real API and private database, 48/48 (`0159fdec`); not deployed |
| Security verified | Partly: security 31/31 and scenario J; PCI attestation open |
| Contract tests pass | Met for the synthetic reference (33/33) and documentation fixtures |
| Available real sandbox tests pass | **Not met:** none available (no accounts) |
| Product E2E pass | Met, SIMULATED (xp-21 to xp-28) |
| Cloud portability | Met, FIXTURE_TESTED (J1 to J6) |
| Gaps resolved or explicitly blocked | Met: every G1 to G23 has a status, owner and dependency ([`PAY_GAP_TRACEABILITY.md`](PAY_GAP_TRACEABILITY.md)) |
| Operational docs complete; external dependencies documented | Met (this set; D01 to D34) |
| Production activation fails closed | Met |
| **Gate D** | **Open.** It needs a real sandbox run and counsel approval |

## 5. Remaining gaps and blockers, by owner

Dependency ids (Dxx) are in [`PAY_EXTERNAL_DEPENDENCIES.md`](PAY_EXTERNAL_DEPENDENCIES.md). The founder's actions, grouped by stage, are in [`FOUNDER_CHECKLIST.md`](FOUNDER_CHECKLIST.md).

### 5.1 Founder

| Item | Blocks |
|---|---|
| D04 Kashier test account (self-serve, can be done now); D02, D03 Paymob and Fawry sandbox requests | Every SANDBOX_VERIFIED label; Gate D |
| D01 company registration; production merchant accounts | Production |
| D22 merchant model per country | PCI scope, counsel |
| D24, D25 Huawei Egypt region, endpoint and IAM facts; apply `payment_secrets` | Non-local secrets |
| D26 RPO and RTO approval, named alert owners | Operations sign-off |
| D29 Kiorex legal names and tax registration; D28 commission defaults and VAT | Commission invoices, collection |
| D31 FD-R05 marketplace imaging payment | Radiology model B |
| D32 `kiorly_finance` Control Center access | Kiorly finance staff |
| D07 two-person real-mode approval; D27 ASV contract if required | Live mode; PCI |
| D21 Gulf market decision | G18, G19 |

### 5.2 Provider

D10 dispute notice formats (G8), D11 settlement layouts, D13 payout and IPN file specification (G3), D14 wallet ids and Apple Pay and Google Pay enablement (G12), D15 vendor QR (G13), D18 token API (G4), D19 terminals (G11), D20 BNPL (G21), D23 AOCs, D34 Paymob native SDK documentation.

### 5.3 Counsel

D17 funds flow, aggregation, sub-merchants, payouts and stored value: Gate D and G23 split settlement. D22 jointly with the acquirer or QSA. D30 (optional adviser): Kiorex's own B2B invoices. ADR-011 stands, so G6 and G20 are UNSUPPORTED and are not gaps.

### 5.4 Engineering (no external dependency)

| Item | Owner area | Source |
|---|---|---|
| ~~Run the Payment Control Center against a real API and database~~ DONE 4 Dec (SIMULATED, `0159fdec`): 48/48 Playwright + axe on a private stack seeded with pay-core fixtures; two console fixes (dispute reference, settlement file fields); finance role gaps recorded | WS6, kiorex-platform ops | WS6 log |
| ~~Checkout script inventory and integrity detection (threat 5, PCI gap 3)~~ DONE 4 Dec (FIXTURE_TESTED): strict document CSP on every patient web document (script-src 'self' + sha256 of each inline script, no unsafe-inline/eval, script-src-attr 'none', object-src 'none'), written at build time; `scripts/check-csp.mjs` fails the build on an unhashed inline script, an inline handler or a third-party script without SRI (none loaded today); `e2e/csp` fails if a checkout or payment page loads an unlisted script origin and proves injection is blocked; API sandbox page `script-src 'none'`. Hashes stand in for nonces (static hosting) | WS5, web | kiorex-platform `4c779a90`; `apps/web/scripts/csp.mjs` |
| ~~Checkout redirect host allow-list (rest of threat 5 / T-S2), and `e2e/csp` in CI~~ DONE 4 Dec: `PAY_REDIRECT_HOSTS` in every product and the orchestrator (section 2.2). Left: run the Clinic `e2e/csp` in GitHub Actions, not only in the local gate | WS2, WS5, Clinic | Rescore 2.2 |
| ~~Enforcing test for the provider field allow-list, so no medical data is sent (threat 6)~~ DONE `3cb53efe`, BUILT and enforced in CI | WS2 | `PAY_THREAT_MODEL.md` T-I3 |
| ~~Script CSP with hashed inline scripts on the Clinic (both branches), Pharmacy and Lab pay-link pages~~ DONE 4 Dec (Clinic `c0d86beb`/`440eadb3`, Pharmacy `6419551`, Lab `6418f26`) | Clinic, Pharmacy, Lab | Rescore 2.2 |
| Load test on deployed infrastructure (kx-test), deferred by the founder until a sandbox exists. ~~DR drill~~ DONE (RTO 37 s); ~~deploy the alerts~~ DONE on kx-test. Left: apply the snapshot-tag IaC fix (`1845204a`) with its caveat; WAL archiving or point-in-time recovery for pilot and production | WS2, WS4, infra | Rescore 2.2; DR record |
| ~~Schedule gitleaks, semgrep and dependency scans~~ DONE in 8 repos (`40e5cb15`). ~~First-run real findings (`cross-spawn`, Radiology GCM, platform `no-verify`)~~ DONE 5 Dec (section 2.4). Left: reviewed gitleaks baseline; add the scan to kiorex-account, kiorly, kiorex-contracts and kiorex-erx-core; wire `payment_secrets` into `modules/stack` | WS4, infra | WS4 log; section 2.4 |
| Isolated sandbox CI job for the contract kit (ready to switch on with references) | WS1, WS2 | G14 |
| Workspace-level `kiorly-pay-compat --workspace` CI job | WS1 | G7 |
| Clinic: show the `cash_reference` reference on SaaS billing; re-enrol cards saved before migration; use the merchant choice the API now offers (`methods.merchants`, or 422 MERCHANT_AMBIGUOUS with `merchants`; platform `3cb53efe`), or have ops set a `merchantSelection` rule or `isDefault`; test E49 fails between 20:00 and 24:00 UTC on non-UTC machines | Clinic | WS5 log |
| Pharmacy: adopt client 1.3.0 `chargeSavedMethod`; renewal in a joint run | Pharmacy | WS5 log |
| "Choose then confirm" method binding for orchestrated deposits and orders; expiry for unpaid pharmacy and lab orders | WS2, web | WS5 web log |
| Clinic and Nurse payment status in the Kiorly staff app (staff Pay routes not checked) | mobile, Clinic | WS5 mobile log |
| Retire legacy paths after the verification window (migration S6) | WS2, WS5 | [`PAY_MIGRATION_STRATEGY.md`](PAY_MIGRATION_STRATEGY.md) |
| Copy- and search-able Arabic text in PDFs (ToUnicode map in both `bilingual-pdf.ts` copies; Clinic on both branches); issuer on Kiorex receipts (`PaymentIntent` has no market) | WS3 area | WS3 log |
| Second provider's wire format into pay-contract `/psp-vendors` (Kashier lives in the platform adapter) | WS1 | WS1 log |

## 6. What this report does not claim

- No provider behaviour has been observed. Real idempotency, webhook ordering, refund semantics, settlement files and dispute notices are unproven until a sandbox run.
- The load figures come from an in-process run, not deployed infrastructure.
- The Payment Control Center has run against the real API on a private database with a simulated provider only, not on deployed infrastructure.
- No commercial, regulatory, PCI or tax approval is implied by any score.
- Founder-checklist facts come from official pages read on 4 Dec. Sites that refused automated reading are marked NOT-FOUND, never guessed.
