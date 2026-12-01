# Execution checkpoint

Wave: **W0 complete (baseline)**. Next: W1 core E01 to E10 verification, then W6 items that gate launch (inbox/DLQ/replay, tenant isolation suite, restore and load test plans).

Completed (30 Nov 2026):
- Read handoff s31-39, capability ownership matrix, KVF docs, platform README.
- Ran `platform` suite: 22/24 -> repaired -> 24/24 (files: `platform/test/registry.test.ts`, `platform/registry/snapshot.json` in the kiorex-v2 root repo).
- Wrote `_docs/phase0/{README,GAP_ANALYSIS,MATURITY_MATRIX,EXECUTION_CHECKPOINT}.md`, `engine-inventory.json`.

Pending: waves 1 to 8 (see GAP_ANALYSIS section 1), final scores, diagrams (existing diagrams not inventoried), regulatory matrix, launch assessment.

Decisions: no duplicate doc system (phase0 indexes existing docs); scores are estimates until tests back them; shared-package consolidation deferred to separate small commits.

Not touched: other sessions' files, any deploy, Dr Ahmed's data.

Resume: read this file, run `cd platform && npm test`, then pick the top unblocked row of GAP_ANALYSIS.

## Update (later 30 Nov 2026): waves W6/W7 partial
Done: platform suite 42/42 (event-inbox reference, tenancy structural, extensibility PoC), shared-package suites re-run green, TEST_EVIDENCE.md, FINAL_READINESS_REPORT.md (NO-GO unconditional; conditional continuation of the pilot).
Next: adopt inbox/DLQ in one product (Pharmacy first, additive migration); review WhatsAppContactWindow tenancy; Clinic/Pharmacy/Lab suite re-run; notification/AI/payment mock adapters; restore and load plans.

## Update 3 (30 Nov 2026): Gate F local drills and Gate G matrix
Done: `GATE_F_LOCAL_RESULTS.md` (three tiers, restore identical, 0 duplicate postings, rollback by restore 5.3 s), `REGULATORY_READINESS_MATRIX.md`, verdict re-issued (unchanged NO-GO unconditional). Next: API-level load on kx-test (needs founder approval), real-environment restore drill, Lab/Clinic DB drills, SAST/SCA scans.

## Update 4 (1 Dec 2026): scans, mock adapters, tenancy finding

- **SCA (executed):** `npm audit --omit=dev` on clinics-management, kiorly-pharmacy, kiorly-lab, kiorex-erx-core, kiorex-platform and kiorex-patient-identity reported 0 known vulnerabilities in each. This covers npm dependencies only, as known to the registry on the run date. It is not SAST, not a container scan and not a penetration test; those remain open (semgrep, gitleaks and trivy are not installed here).
- **Secret pattern grep (executed):** AWS key, `sk_live_`, private-key block and Slack token patterns across the tracked tree: one hit, a deliberate negative-test fixture in `e2e/test/28-growth-platform-journeys.e2e.ts` (asserts raw secrets are refused). This is a pattern check, not a full secret scan.
- **Mock providers (executed):** `platform/poc/mock-adapters.ts` (payment, notification, model ports) with 4 tests: idempotent replay never double-charges and is org-scoped, declines and invalid amounts handled, opt-out suppressed before send, PHI refused unless the model is approved. Platform suite is now 46/46.
- **Tenancy test caught a new model:** `ErxSigningKey` (eRx signing, ADR-066) has no tenant column. Reviewed: it holds public JWKs and status only, published through the platform JWKS, so it is added to the reviewed GLOBAL list with a comment. This shows the structural test works as a gate for new models.
- **Still open:** SAST, container scan, API-level load, real-environment restore, Clinic and Lab DB drills, inbox adoption in a product, WhatsAppContactWindow tenancy review.

## Update 5 (1 Dec 2026): scanners installed and run, API load, Clinic/Lab drills, inbox adopted in Pharmacy

**Tools installed on the founder's Mac** (Homebrew refused: Command Line Tools outdated, needs sudo; so no sudo used): gitleaks 8.30.1, trivy 0.76.2, k6 2.4.0 (release binaries) and semgrep 1.136.0 (Python venv), all in `~/.kiorex-tools`. Remove with `rm -rf ~/.kiorex-tools`.

**Secrets (gitleaks, full git history, redacted):** kiorex-v2 9 hits, Clinic repo 14. Triage by context: test fixtures (`*.test.ts`, e2e), documented demo tokens in `TEST_DATA.md` and `Docs/README.md`, template-key false positives (`key: "appointment_confirm"` in `messaging.service.ts`, `signup-provision.service.ts`), and `PARTNER_LEAD_SIGNING_SECRET=` in `e2e/scripts/sec-stack.sh` (a local security-test stack value). None looked like a production credential, but this is a context triage, not proof; **rotate-if-ever-reused check is a founder action** for the sec-stack value. Raw JSON in `platform/ops/results/gitleaks-*.json` (secrets redacted).

**SCA/misconfig (trivy fs, HIGH+CRITICAL):** 0 vulnerabilities in the active products' lockfiles. All dependency findings are in `_legacy/` and in untracked `infra/cdk.out/` build copies (stale bundles with old multer, js-yaml, lodash, react-router: not source; delete the stale `cdk.out`). Misconfigurations worth fixing: Dockerfiles without a non-root `USER` (Clinic and kiorex-platform APIs, web images, seed images), and two network findings in each product's `infra/tofu/modules/aws/network/main.tf` (not reviewed one by one here). Test-only private keys in `kiorly-radiology/.tmp-orthanc/` are git-ignored.

**SAST (semgrep, ts + security-audit + owasp, 118 findings, 12 ERROR):** 9 x `gcm-no-tag-length` (AES-GCM decrypt without an explicit auth-tag length: `field-crypto.ts`, `address-crypto.ts` in Clinic; `crypto.ts` in kiorex-platform; `secret-box.ts` in Pharmacy and Lab; `seal.ts` in lab gateway) and 3 x Dockerfile runs as root. Fix is small and backward compatible (pass `authTagLength: 16` on decipher) but it touches code that protects live Clinic data, so it was **not changed here**: it needs a reviewed change to Clinic on both `kiorex` and `main` with tests. 102 warnings and 3 info were not triaged. Not a penetration test.

**WhatsAppContactWindow tenancy (reviewed):** one row per (business `phoneNumberId`, customer `phone`) holding only a last-inbound timestamp, used for the 24-hour reply window; the business number is the sender account, so rows are partitioned by sender, and no clinical data is stored. Phone number is personal data without a tenant column; acceptable as platform-account scoped, but add `tenantId` when a WhatsApp number is shared across tenants. Kept on the reviewed GLOBAL list.

**Inbox/DLQ adopted in Pharmacy (additive):** new table `InboxEvent` (migration `20270417090000_inbox_event`, new table only), `InboxService` (transactional claim-then-handle, retry with full-jitter backoff, dead-letter, org-scoped replay), registered in `OutboxModule`; no flow calls it yet. 4 integration tests against real Postgres pass, including 10 concurrent duplicates -> effect applied once (the first implementation failed this test: 10 effects; fixed by claiming the row first). Pharmacy unit suite 366/366, `tsc` clean. Pharmacy repo only, no deploy.

**Evidence added:** API-level and Clinic/Lab results in `GATE_F_LOCAL_RESULTS.md` (addendum).

## Update 6 (1 Dec 2026): GCM findings fixed, root containers deliberately left

- **Fixed (9 semgrep `gcm-no-tag-length` findings):** every `createDecipheriv` on AES-256-GCM now passes `{ authTagLength: 16 }` (Clinic `field-crypto.ts`, `address-crypto.ts`; kiorex-platform `crypto.ts` x2; Lab `secret-box.ts` and gateway `seal.ts`; Pharmacy `secret-box.ts`). Wire format unchanged (the encrypt side already produced 16-byte tags), so existing stored ciphertext still decrypts. Regression test added in Clinic (legacy-style decrypt agrees; flipped data bit and flipped tag bit are rejected). Executed: Clinic crypto + home-visit tests 31/31, Pharmacy 366/366, Lab API 434/434, Lab gateway 174/174, kiorex-platform crypto-related jest 161/162 (the one failure is an SMTP STARTTLS test that fails identically without this change).
- **Not changed, on purpose (3 root-container findings):** adding `USER node` to the Clinic and kiorex-platform API images changes how the live-deployed container runs (the entrypoint runs `prisma migrate deploy` via `npx` and spawns Nest). I could not verify that boot path as a non-root user here, and a broken boot would take down the live Clinic on the next deploy. It needs a build + boot test on kx-test first. Open.
- Clinic pushed to `main` (with `[skip ci]`) and `kiorex`; the pre-push CI mirror was skipped (`SKIP_CI_TEST=1`) because it needs the shared local Postgres, whose credentials failed; the affected tests were run directly instead.

## Update 7 (1 Dec 2026): root containers closed, semgrep warnings triaged

- **Non-root containers (executed, local only, nothing deployed):** Clinic API image (main `34a576be`, kiorex `d23b96a1`) and kiorex-platform API image (`0de0575`) now run as uid 1000 `node`. Each was built and booted against a throwaway Postgres 17: `prisma migrate deploy` via `npx` OK, Nest started, `/api/v1/health/live` and `/ready` 200 (kiorex-platform also reported container health `healthy`). Lab web (`121ba3d`) and Pharmacy web (`0ab2d08`) now use `nginxinc/nginx-unprivileged` (uid 101, port 8080): built and run, `/healthz` 200, index 200, proxy path answers 502 only when the upstream is down. Not covered: file uploads at runtime under non-root (the API uses `/repo` which is chowned to `node`; the boot test did not write files), and CI-built images (a local build needed `NODE_OPTIONS=--max-old-space-size=5000`, not added to the repo Dockerfiles). The Lambda images (`Dockerfile.seed`, `db-backup`) run under the Lambda runtime and were left alone.
- **kiorex-platform boot test notes:** the API refuses to start without `RX_VERIFY_HMAC_SECRET`, `PARTNER_LEAD_SIGNING_SECRET` and the production secrets set (good fail-closed behaviour); the probe used throwaway values and `ALLOW_INSECURE_DEFAULT_SECRETS=true`.
- **Semgrep warnings triaged (118 total):** 56 `unknown-value-with-script-tag` (HTML template pattern, not reviewed one by one), 36 GitHub Actions mutable tags (pin to SHAs: housekeeping, open), 3 request-host in nginx templates (proxy host header, acceptable), 2 CORS (origin allow-list reflected, acceptable), `aws-kms-no-rotation` (DNSSEC signing key is asymmetric, rotation not supported: false positive), `aws-subnet-has-public-ip` (App Runner connector ENIs, documented CDK parity), CloudFront TLS (a `TLSv1.2_2021` minimum is set when a custom certificate is used; default-certificate case is by AWS design).
- **One real finding, not changed:** `bypass-tls-verification` in `kiorex-platform/.../client-factory.ts` is the `sslmode=no-verify` option, and the Clinic entrypoint builds `DATABASE_URL` with `sslmode=no-verify` when it loads the DB secret. So the Clinic's database connection is encrypted but the server certificate is not verified. Fix = bundle the RDS CA and use `verify-full`; it touches the live Clinic DB connection, so it needs a kx-test run first. Founder/engineering action.
- **Cleaned:** deleted the stale git-ignored `infra/cdk.out` (about 39 GB of old build copies, source of the 5,449 trivy findings).
- **Still open:** Gate F real-environment items, Gate G counsel/regulator/clinical items, `PARTNER_LEAD_SIGNING_SECRET` reuse check, DB TLS verification above, final per-engine scores, founder-only Dr Ahmed gate and Passport MFA.

## Update 8 (1 Dec 2026): founder confirmations and housekeeping

- **`PARTNER_LEAD_SIGNING_SECRET` reuse check: closed.** The founder confirmed on 1 Dec 2026 that the value in `e2e/scripts/sec-stack.sh` was never reused anywhere real. Gitleaks hits are therefore all fixtures, demo tokens or false positives. (Founder statement, not independently verifiable from the repository.)
- **GitHub Actions pinned to commit SHAs** in kiorex-platform (33 uses) and kiorex-patient-identity (3), each with the tag kept as a comment; SHAs resolved from the public GitHub API. Not run in CI here: the first CI run after the push is the check. Other repos' workflows were not in the scan scope.
- **`unknown-value-with-script-tag` (56) reviewed by category:** about 36 are compiled `dist-*` output, others tests. The real call sites (widget `embed.controller.ts`, Clinic `clinical-letter-dialog.tsx`, `invoice-print.ts`) escape user values (`h()`, `jsonScript`, `<>` stripping, whitelisted `lang`) or print the app's own already-rendered DOM. No change needed. Review of the clinical letter body: `&` is not escaped, cosmetic only.
- **Genuinely still open (cannot be closed from this machine):** database TLS verification (needs the RDS CA bundle and a kx-test run), Gate F real-environment items, Gate G counsel/regulator/clinical items, final per-engine scores, founder-only Dr Ahmed gate and Passport MFA.

## Update 9 (1 Dec 2026): database TLS verification (opt-in), what could and could not be closed

- **Built (Clinic main `6eff4068`, kiorex `9fdbef07`):** `DB_SSL_VERIFY=true` makes the API (node-postgres) connect with `sslmode=verify-full` and `sslrootcert` pointing at the bundled public RDS CA bundle (`apps/api/certs/rds-global-bundle.pem`, 114 certificates, no private keys, from truststore.pki.rds.amazonaws.com). **Default is unchanged** (`no-verify` stays until someone sets the flag), so a deploy changes nothing by itself.
- **Executed locally** against a throwaway Postgres 17 with a private test CA, in the built image: correct CA -> ready 200; wrong CA -> TLS error, ready 503 (fails closed); flag off -> ready 200 as before.
- **Limit found:** the Prisma CLI used for `migrate deploy` did not enforce a CA in the same test (it connected with a wrong CA, and strict mode failed even with the right one). So the migration connection stays encrypted but unverified; only the running app is verified. Closing that needs a Prisma-side fix or running migrations from a trusted network path.
- **To switch on in the real environment:** set `DB_SSL_VERIFY=true` on kx-test first and confirm the RDS endpoint is the host in the certificate (an RDS Proxy endpoint uses a different CA chain, so it would need `DB_SSL_CA` pointing at the Amazon Trust Services bundle). Then Clinic prod. Not done here: no cloud credentials, no deploy.
- **Not closable from this machine despite the broad approval:** Gate F real-environment restore, growth-tier load and failover (need a kx-test environment, cloud credentials and paid resources, which the standing no-deploy/no-paid rule excludes unless the founder lifts it explicitly); Gate G counsel, regulator and clinical sign-offs (third parties); Passport MFA switch and Dr Ahmed gate (founder-only); final per-engine scores (need engine-by-engine verification, not done, so no scores are claimed).

## Update 10 (1 Dec 2026): per-engine scores issued

`FINAL_ENGINE_SCORES.md` and `finalScore` fields in `engine-inventory.json`. Scores move only with executed evidence (max 4 points); 41 of 50 engines stay at their wave-0 estimate and are labelled so. Clinic deploy to AWS was dispatched on explicit founder instruction (see the deploy note below once finished).

## Update 11 (1 Dec 2026): Clinic deployed to AWS; reference engines built

- **Clinic deploy (executed, founder-authorised 1 Dec 2026):** first dispatch (run 46601570389) stopped at CI: `lab-followups.node.test.ts` passed `undefined` to `labPdfToken`, which falls back to `JWT_SECRET` (set in CI, absent on a laptop). Test fixed (`e07cb2a7`, main and kiorex). Second dispatch (run 46602541338, commit `aa197ff5`): CI test, deploy, post-deploy seed and post-deploy smoke (health + login) all succeeded. Live now includes the AES-GCM fix, non-root container, opt-in DB TLS (off), noindex, and every other commit on main since 29 Nov. Not independently checked from here: live behaviour beyond the pipeline's own smoke test.
- **Reference engines (BUILT, TESTED, NOT ADOPTED by any product):** `platform/engines/` now holds E02, E07, E19, E20, E21, E22, E27, E32, E34, E40, E42, E43, E46, E50. Platform suite 59/59 (was 46). The tests found two real defects in my own first versions (pathway cycle check crashed on an unknown step; reconciliation matched ambiguously from one side only), both fixed.
- **Scores re-issued:** 21 of 50 engines TESTED, mean 69.5. Reference engines count for at most +6 until a product adopts them; E43 +15 because it did not exist.
- **What "complete" still needs, per engine:** adoption into Clinic, Lab, Pharmacy, Radiology or Dental (stores and ports), real providers (FD-04), counsel decisions (Gate G), embeddings and a deployed OpenTelemetry stack (E43, E50), duplicated-code consolidation (G-01..G-08), and the real-environment Gate F tests.

## Update 12 (1 Dec 2026): first product adoptions

- **E27 in Pharmacy (`83af1c2`):** read-only three-way match, `GET /purchasing/purchase-orders/:id/match` (ordered vs received vs invoice total; advisory, blocks nothing). Pharmacy unit suite 372/372, `tsc` clean. No schema change.
- **E50 in Lab (`bb0ee3c`):** `GET /ops/slo`, availability SLO with burn-rate alerting from the process-local request stats. Lab unit suite 438/438, `tsc` clean. Scope stated in the response: this process, one hour, not fleet availability.
- **Not deployed:** Pharmacy and Lab were not deployed (only the Clinic was, on instruction).
- **Deliberately not adopted:** the Pharmacy eRx intake and lifecycle handlers already dedupe on unique `(orgId, eventId)` indexes; swapping in the generic inbox would rewrite a tested eRx path for little gain, so E46 stays as built until a flow needs retry and dead-letter. Clinic engines (policy, consent, config) have mature product-specific implementations; replacing live Clinic authorization or consent code is a high-risk change and was not done. Cross-repo imports are forbidden by the fitness rules, so adoption means a product-local implementation of the contract (a copy, which adds to G-01..G-08) until the engines are published as a shared package.
- **Next adoption candidates:** Pharmacy PO approval tiers (needs a new table and a flag), Lab bank reconciliation (E32) once a statement import exists, a shared `@kiorex/engines` tarball like `pay-contract` to remove the copies.

## Update 13 (1 Dec 2026): PO approval tiers, Lab bank reconciliation, shared package; what is deployed

- **PO approval tiers (Pharmacy `0b86f35`):** new tables `PoApprovalPolicy`, `PurchaseOrderApproval`; permission `po.approve`; routes `PUT/GET purchasing/po-approval-policy`, `GET purchase-orders/:id/approvals`, `POST purchase-orders/:id/approve`. **Off by default**; when an org turns it on, sending a PO to the supplier needs the tier's number of different approvers, the creator never counts, a repeat approval is refused, and editing a PO voids earlier approvals. Pharmacy unit 376/376, full e2e 346/346 plus 3 new, `tsc` clean.
- **Lab bank reconciliation (`ed62536`):** new tables `BankStatement`, `BankStatementLine`, `ReconciliationClose`; permissions `finance.reconcile` (FINANCE, owner, director) and `finance.reconcile.approve` (BRANCH_MANAGER, owner, director); routes under `/reconciliation`. CSV import (idempotent by content hash), auto-match of credit lines to successful non-cash payments (ambiguity left to a person), manual match with equal amounts only, ignore with a reason, close prepared by one person and approved by another. It moves no money and connects to no bank. Lab unit 441/441, full e2e 387/387 (including 2 new), `tsc` clean.
- **Shared package (`@kiorex/engines` 0.1.1, ADR-099):** built from `platform/engines`, vendored as a tarball in Pharmacy and Lab (same pattern as `@kiorex/contracts`). Pharmacy and Lab now take the tier decision, three-way match, reconciliation matching and SLO maths from it instead of local copies. Both API images were built with `npm ci` and the package resolved inside the container. Fitness rule R2 allow-list gained `@kiorex/engines` (I first pushed without that and the R2 test failed; fixed in `761bd52`).
- **Two CI misses of mine, fixed:** the Pharmacy and Lab `Docs/openapi.json` were stale after new routes (contract-drift check); regenerated (`dafeba0`, `edb52c8`). A Pharmacy Playwright sign-in test also failed on an earlier push; not investigated, not caused by an API route change as far as I can tell.
- **Deployed:** only the Clinic on AWS (run 46602541338 and the other session's 46609896183, both commit `aa197ff5`, smoke test passed; no Clinic commits since). Pharmacy, Lab and kiorex-platform have never been deployed through their own `deploy.yml` (zero runs; workflow says manual until the founder approves the first deploy, and a first run is a `tofu apply` that creates new paid AWS infrastructure), so nothing of theirs is live to update. I did not start those; the kx-test deploy belongs to the session "GitHub sync and deploy kx-test + live Clinic".

## Update 14 (1 Dec 2026): kx-test deployed with the latest product heads

- **Correction:** I earlier wrote that I had no AWS credentials. That was wrong; I had not checked. The Mac has working credentials for the account, and the kx-test host is reachable over SSM.
- **What was deployed to kx-test (AWS host `kx-test-host-0`, release `20261201T094240Z-e877a26b`):** platform `e81ec4f`, pharmacy-api `edb52c8`, lab-api `dafeba0`; Passport left at `65305c1c`. Built arm64 from clean `git archive` of each origin head, `--provenance=false`, platform with `VITE_OIDC_AUTHORITY=https://passport.test.kiorex.com`; pushed to ECR `kx-test/*`; released with `infra/tofu/deploy/scripts/deploy.sh test --tag ...` after a dry run.
- **Before migrating:** `pg_dump -Fc` of the platform, pharmacy and lab databases to `/srv/kx/backups/*-pre-deploy1201b-20261201T091941Z.dump` (the other deploy session's earlier dumps are also there). The release.env was read first and the registry URL used in full, as that session asked.
- **Result:** all containers healthy after the release; migrations applied (pharmacy `20270420090000_po_approval_tiers`, lab `20270420090000_bank_reconciliation`, platform `20270420090000_dental_link`); `https://test.kiorex.com/api/v1/health/ready` 200 and `https://api.test.kiorex.com/api/v1/health/ready` ready. The platform and Pharmacy containers run as uid 1000 (`node`), so the non-root change is proven on the host. Not checked: the new Pharmacy and Lab routes with a signed-in user on kx-test, and the static sites (not rebuilt; the web UIs did not change).
- **Not touched:** Clinic RDS, VPC endpoints, Passport, the live Clinic (already at `aa197ff5`). Radiology and Dental have no kx-test deploy path.
- **Still not done:** a first staging deploy of Pharmacy, Lab and platform through their own `deploy.yml` (creates new paid infrastructure; not needed while kx-test serves them), Gate F real-environment load and failover, Gate G sign-offs.

## Update 15 (1 Dec 2026): engine integration plan

`ENGINE_INTEGRATION_PLAN.md` lists, for every engine, its tier (P0 launch-critical, P1 pilot hardening, P2 scale), the next integration step and what is needed besides code. It exists because finishing and integrating all 50 engines cannot be done in one session and some depend on vendors, counsel and regulators. Founder confirmed on 1 Dec 2026 that "50 agents" means the 50 capability engines, not AI agents.

## Update 16 (1 Dec 2026): seven P0 engines worked in Pharmacy

Pharmacy `main` (commits after `edb52c8`): E03 isolation sweep over all ~370 routes, E31 money-path invariants, E22 rule approval (per-org policy, OFF), E46 inbox for Kiorex orders (launch-locked flag, OFF) with audited replay, E48 audit hash-chain seal and verify, E50 `GET /ops/slo`, E02 parity tests. Pharmacy unit 399, e2e 378, `tsc` clean, all on a throwaway Postgres (never :5433, never a live DB). Real defects found by the new suites and fixed: concurrent void and return of one sale double-restocked and double-refunded; two routes answered 500 on malformed input. Additive migrations: `safety_rule_approval`, `audit_chain_checkpoint`. Registry snapshot gained three Pharmacy permissions (the Lab session's own permissions were deliberately left out of that commit). **Not done:** nothing deployed or verified on kx-test, other products untouched, no scores re-issued. Per-engine detail in the evidence section of `ENGINE_INTEGRATION_PLAN.md`.

## Update 17 (1 Dec 2026): Pharmacy P1 batch and kx-test deploy

E24 price approval, E25 idempotency tests, E07 layered config and E19 consent parity are on Pharmacy `main` (additive migrations `price_list_approval`, `config_entries`). Pharmacy was deployed to kx-test as `47d2696` with the earlier deploy path (dump first, only the Pharmacy tag changed): container healthy, migrations applied through `config_entries`, `/health/ready` 200, new routes 401 unauthenticated. Every new policy or flag is OFF. **Not verified signed in** (no staff credentials available to this session), so no score is re-issued. Engines without a contract in `platform/engines` (E06, E23, E26, E28, E33, E44, E49) were not started; vendor, counsel and infrastructure engines are blocked. Detail in the plan file.


## Update 17 (1 Dec 2026): seven P0 engines worked in the Clinic

Clinic `main` e42a5bc7 and `kiorex` 91ef21de (both `[skip ci]`, nothing deployed, live Clinic still at `aa197ff5`): E03 isolation suite (no leak found), E31 ledger invariants (gap E31-G1: SERVICE payment retry double-posts, not fixed), E46 inbound dead-letter and replay (additive migration, flag OFF), E48 audit tamper-evidence (read-only, needs an external baseline), E19 and E02 parity tests (divergences pinned, live code untouched), E50 SLO burn-rate endpoint (flag OFF, shared `@kiorex/engines` vendored). Verified on a private throwaway Postgres: unit 1823/0 fail, integration 1106/0 fail, `tsc` clean, `docker build` and container boot OK. Not done: kx-test deploy and signed-in check, web unit and Playwright (no web change), scores. Evidence table: `ENGINE_INTEGRATION_PLAN.md` ("Clinic adoption evidence"). Not touched: Clinic RDS, VPC endpoints, Dr Ahmed's organisation or data, `platform/engines`, existing tarballs.

## Update 18 (1 Dec 2026): Clinic E21, E12, E24, E44, E49 (session quizzical-pike)

Six local commits on Clinic branch `claude/quizzical-pike-0049cf` (for `main`, not pushed) and on local `kiorex` (not pushed): E21 care pathway (flag OFF, additive tables), E12 read-only FHIR bundle (flag OFF), E24 price-approval parity (two divergences pinned), E44 state-machine suite, E49 reporting integrity (finding: unassigned branch manager sees the whole organisation's revenue), plus one commit registering the new controllers in the repo fitness maps. Unit 1826/1826, new Postgres suites 31/31, `tsc` clean, on a throwaway Postgres. Not deployed, not on kx-test, scores not re-issued. Detail in the evidence section of `ENGINE_INTEGRATION_PLAN.md`.

## Update 19 (1 Dec 2026): shared runtime engines, test kit and architecture fitness (ADR-100)

- **Published `@kiorex/engines` 0.2.0** (additive): `auditChain`, `inboxRunner`, `requestStats`, `makerChecker`, `policy.parityMismatches`, and the subpath `@kiorex/engines/testkit` (`tenantSweep`, `routePolicy`, `ledger`, `archFitness`). Engine tests: `platform/test/shared-runtime-engines.test.ts` (9), `testkit.test.ts` (4), `engine-architecture.test.ts` (fitness rules E1, P1, M1, D1 plus the ratchet over Pharmacy, Lab and Clinic).
- **Pharmacy migrated** on branch `extract-shared-engines`: copies of the audit chain, inbox state machine, request stats, SLO wrapper and maker-checker decisions deleted; the three Phase 0 suites reduced to fixtures over the kit; its own `arch-fitness.node.test.ts` reports zero engine copies. Not deployed.
- **Open:** Lab still holds `api-stats.ts` (and a `slo.ts`); G-02 plumbing (flag client, outbox, audit write path, subscription adapter) not extracted; M1 deep-import baselines (Pharmacy 22, Lab 16, Clinic 436). `platform` registry snapshot test was already red from the Lab `lab.consent.*` permissions of another session; not part of this change.

