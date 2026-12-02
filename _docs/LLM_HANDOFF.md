# Agent handoff: Kiorex and Kiorly (canonical, rewritten 1 Dec 2026)

One file for any AI agent that continues this work. It is deliberately short and links to the registries and handbook instead of copying them. The previous 584-line history (sections 1 to 43) was removed as stale; Git keeps it (`git log --follow _docs/LLM_HANDOFF.md`). **Where this file and the code disagree, the code wins; where this file and a founder instruction disagree, the founder wins.** Anything not proven here is UNVERIFIED, not "done".

## 0. Read in this order
1. This file. 2. `AGENTS.md` and `CLAUDE.md` (permanent rules). 3. The master prompt `Kiorex_Kiorly_50_Engines_Master_Prompt.md` (founder copy in `Work/Kiorex/AI Prompt Project Understanding/`; a context and verification brief, not proof anything is built). 4. `platform/traceability/README.md` and the registries it lists (engines, events, flows, readiness, gaps). 5. `_docs/handbook/` (12 documents; `_docs/README.md`, removed files in `_docs/DOC_MAP.md`). 6. `_docs/LAUNCH_PREPARATION_GUIDE.md` (living open-items list). 7. `_docs/phase0/EXECUTION_CHECKPOINT.md` and `FINAL_READINESS_REPORT.md` (verdict and gates).

Status vocabulary (use it, never invent a stronger word): PLANNED, BUILT, FIXTURE_TESTED, SIMULATED, LOCAL_E2E_TESTED, DEPLOYED, SIGNED_IN_VERIFIED, ENABLED, UNVERIFIED, BLOCKED, NOT_APPLICABLE. "Built" is not "deployed", and "deployed" is not "signed-in verified" or "enabled".

## 1. What this is
One business, one healthcare ecosystem for Egypt (one live market; the API is multi-market; Saudi and UAE adapters are scaffolds). **Kiorex** is the patient marketplace. **Kiorly** is a suite of independent provider SaaS products that each work without Kiorex. The marketplace is an optional channel, never the source of truth for provider clinical or inventory data. Nurse is an EDITION of Clinic (`Organization.edition`), not a vertical or a repo. One staff app (`com.kiorly.app`, plain name "Kiorly") and one patient app (`com.kiorex.app`).

Founder: Mohamed Shall (Gulf time). Workspace root: `/Users/shall/Documents/Peraonal/Work/kiorex-v2/` (repo `kiorex-workspace`, branch `main`). Founder preference memory lives outside the repo (`~/.claude/projects/.../memory/`).

## 2. Repositories (remote tips audited 1 Dec 2026; run `git fetch` and trust Git over this table)
All remotes are `git@github.com:mshall/<repo>.git`. Local folders are under `kiorex-v2/` unless noted. Several local checkouts lagged their remotes at audit time (platform by 33 commits, Clinic main by 15): fetch before reading, never pull over uncommitted work, and read a remote tip without touching a working tree via `git archive origin/main | tar -x -C <dir>` (see `platform/traceability/snapshot.mjs`).

| Product / package | Repo and branch | Tip 1 Dec | Test command (repo root unless stated) |
|---|---|---|---|
| Kiorly Clinic (+ Nurse) | `clinics-management` **`main` and `kiorex`** (both, always). Local `Work/kiorly-clinics-management` is on `main`, `kiorex-v2/clinics-management` is on `kiorex` | main `a299e124` | `npm run typecheck`, `npm run test:unit`, `npm run test:integration -w apps/api` (private DB and ports) |
| Kiorex marketplace, Pay, growth, ops (`kiorex-platform`) | `main` | `ad2a8091` | `npm run typecheck`, `npm test` (private DB) |
| Kiorex Passport (`kiorex-account`) | `main` | `2e158799` | `npm test` (vitest) |
| Kiorly Pharmacy | `main` | `242a3532` | `npm test` (node:test unit, then e2e runner) |
| Kiorly Lab | `main` | `751ae96d` | `npm test` (prepares a test DB) |
| Kiorly Radiology and Dental (`kiorly-radiology`) | `main` | `bbbb6bde` | `npm test` (9 workspaces; Dental is BETA) |
| Kiorly staff app (`kiorly`) | `main` | `baf1debd` | `npm test` (jest), `npm run typecheck` |
| `@kiorex/contracts` | `main` | `02be7502` (1.25.0) | `npm test` (vitest) |
| `@kiorex/erx-core` | `main` | `a48944e4` | `npm test` |
| `@kiorex/patient-identity` | `main` | `47731c47` | `npm test` |
| `@kiorex/pay-contract` | `main` | `d07e7424` | `npm test` |
| `@kiorex/engines` (source `platform/engines`, package `kiorex-engines`) | workspace `main` | source 0.7.0 | `cd platform && npm test` |
| Workspace (docs, e2e, governance, registries) | `kiorex-workspace` `main` | see `git log` | `cd platform && npm test` (172 tests incl. traceability fitness) |

Consumers install shared packages as vendored tarballs (`vendor/*.tgz`), not from a registry. Pins differ per repo (engines: Clinic 0.1.1, Pharmacy 0.3.0, Radiology/Dental and platform 0.5.0, Lab 0.7.0; contracts pinned 1.21.0 against index 1.25.0): `platform/traceability/engine-product-map.json`. To change a shared engine: edit `platform/engines`, bump `kiorex-engines/package.json`, `node kiorex-engines/build.mjs && npm pack`, copy the tarball into each consumer's `vendor/`, update its `package.json` (a same-version rebuild is not picked up).

Local development: Postgres at `localhost:5433` (user `postgres`, binaries in `/Users/postgres/bin`, cluster `kiorex-v2/.pgdata`), `psql` at `~/.local/bin/psql`. Ports: Clinic API 3010, Clinic web 5174, Kiorex API 4000, Kiorex web 5180, Passport 4400, Pharmacy 3100, Lab 3200, Expo 8081. **Never use 3000, 5173, 5175** (the founder's other checkout) and never run tests against the shared databases (`kiorly`, `kiorex_platform`, `kiorex_account`, `kiorly_pharmacy`, `kiorly_lab`): use private databases and ports (`e2e/scripts/*-stack.sh`). Local wiring: `INTEGRATION.md`, `TEST_GUIDE.md`, `DEMO_DATA.md`.

## 3. Architecture in one screen
Three layers (ADR-074, ADR-096; rules R1 to R14 in `_docs/handbook/02_Architecture_and_Diagrams.md`): (1) one domain engine per vertical (Clinic, Pharmacy, Lab, Radiology, Dental); (2) the Kiorly Vertical Framework (`kiorly-radiology/packages/vertical-framework`: manifests, capabilities, ports; libraries, not a service); (3) shared engines with one owner each (`@kiorex/engines`, `erx-core`, `patient-identity`, `pay-contract`, `contracts`). Market packs hold country rules; infrastructure sits behind adapters. Products never share a database or import each other's source; they integrate over versioned contracts, HMAC-signed REST and outbox webhooks. Clinic is the only system of record for appointments (ADR-005); Kiorex books through idempotent holds. Clinical and payment state machines are separate. `cd platform && npm test` fails on cross-product imports, cross-product DB access, `@aws-sdk` outside adapters, tax-authority code, clinical AI on by default, manifest drift and duplicate ADR numbers. A rule you must break needs an ADR, never a silent exception or a waiver added to green CI.

## 4. The 50 engines (E01 to E50) and where they live
Logical capabilities, not 50 services and not the AI-agent roadmap. The single source of ownership is `platform/traceability/engine-registry.json` (owner package, code paths, ports, state owner, persistence boundary, events owned), with `engine-product-map.json` (50 x 8 adoption, heuristic path signatures) and `engine-readiness-matrix.json` (independent status dimensions). Phase 0 scores: `_docs/phase0/engine-inventory.json`, `FINAL_ENGINE_SCORES.md` (21 of 50 test-backed, mean 69.9, no engine marked complete). Highlights: E01 lives in Passport (`kiorex-account`); E10 in `@kiorex/patient-identity`; E16 in `@kiorex/erx-core`; E30 in `@kiorex/pay-contract` plus platform `src/pay`; E31 and E32 in platform `src/pay`; E46 outbox is copied in four repos (G-02) with the shared inbox in `@kiorex/engines`; E43 (RAG) is a reference primitive only. The dependency graph has no package or module cycles (`engine-dependency-graph.json`).

## 5. The six flows (as built vs intended, with diagrams and failure paths)
Registration, appointment booking, eRx issue to dispense, lab order to release, radiology referral to report, payment to reconciliation: `platform/traceability/user-flow-registry.json` and the generated section of `_docs/handbook/03_Engines_and_Verticals.md`. Failure-path test pointers are keyword matches, not reviewed coverage; `e2e-coverage-matrix.json` claims no results. Cross-product e2e scenarios live in `e2e/test/*.e2e.ts` (real local stack, `e2e/README.md`).

## 6. Events and contracts
`kiorex-contracts` holds `events/index.json`, `events/*.schema.json`, `flags/catalogue.json`, OpenAPI and HMAC helpers; changes are additive only and wire names and aliases (such as `APPOINTMENT_RESCHEDULED`) are preserved. The index has **138 events** (19 emitted, 4 Kiorly extras, 115 v2-draft), which says nothing by itself about live publication. Real emission and handler evidence per event and the discrepancies (17 registered events with no emission site, `WAITLIST_OFFER` without a Kiorex handler, `LabReportCorrected` without a consumer, unregistered local and internal topics) are in `event-producer-registry.json`, `event-consumer-registry.json` and `event-discrepancies.json`. The Kiorex consumer route is `kiorex-platform/apps/api/src/webhooks/webhooks.service.ts` (unknown types are acknowledged and ignored). No PHI in cross-product payloads. CI fitness: `node platform/traceability/check.mjs` (ratchet in `fitness-baseline.json`).

## 7. Environments: built vs deployed vs enabled
- **Live Clinic** (one pilot organisation, Dr Ahmed Shall; App Runner + RDS, outside OpenTofu): last recorded at `aa197ff5`; origin/main is ahead and not deployed. Every Clinic change must stay backward compatible and neutral by default.
- **kx-test** (AWS eu-central-1, OpenTofu applied): platform, Passport, Pharmacy and Lab on one host with a private Postgres, earlier code (releases 27 Nov and 1 Dec; `infra/tofu/docs/DEPLOY_LOG.md`). Rollback by `deploy.sh test --rollback` is UNPROVEN. Nothing here is SIGNED_IN_VERIFIED by an audit; the log records a partial Passport sign-in run limited by an OTP rate limit.
- **kx-pilot**: code only. **kx-pro**: Egypt on Huawei Cloud is a decision, not provisioned; region availability, residency and approvals unverified.
- **Radiology and Dental**: BUILT and pushed, not deployed. Staff and patient apps: simulator and fixture tested only; real devices and store readiness unverified.
- Promotion rule: before test to pilot to prod, ask the founder whether to carry data over or keep it separate (`IDENTITY_PROMOTION_MODE=ask|carry|separate`).
- Phase 0 verdict: **NO-GO for an unconditional baseline** (gates F operations and G regulatory not passed; D financial integrity not passed); conditional continuation of the Egypt pilot with restricted features off. Do not change the verdict without reproducible evidence.
- Hosts and URLs: `_docs/environments/`, `_docs/registry/service-url-registry.yaml` (`node _docs/registry/validate-registry.mjs`). Never type a host into code.

## 8. Flags
`kiorex-contracts/flags/catalogue.json`: 122 flags (52 Module, 35 Launch-locked, 20 Integration, 9 Commercial, 6 AI); catalogue default state ON. Every capability can be switched OFF from the Kiorex super admin at global, market or org scope (ADR-023); launch-locked flags are effective only with gate evidence (ADR-024); **safety controls are never flags** (ADR-025). Off returns 403 `FEATURE_DISABLED {key,scope}` and never hides data. OFF by decision in practice: eRx signing and trust enforcement (no key), all `dental.*`, Radiology flags, provider-port wiring (`KX_WIRE_*` plus `PROVIDERS_<FAMILY>_ENABLED`), growth money and messaging features, clinical AI. Live flag values on the environments were not read by the audit.

## 9. Standing rules (founder decisions; do not violate)
1. No tax-authority integration anywhere (no ETA, ZATCA, FTA); only configurable invoice tax lines and exports; a repo test enforces it.
2. Third-party providers (messaging, PSPs, maps, AI, PACS, analyzers) default to MOCK. Real mode fails closed behind approvals, sandbox evidence, legal and clinical gates. Never simulate a successful real transaction. Secrets by reference only, never in code, logs, docs or Drive.
3. Never invent prices, fees, commissions, availability, legal wording, interfaces, credentials or integration success. Unset means no charge.
4. Money: Kiorex Pay and Kiorly Pay are orchestration, not a stored-money wallet. Patient credit and provider credit are separate closed-loop ledgers; bank-only provider payouts (cash settles through the settlement flow); two-way commission visibility; the counsel gate on funds flow stays.
5. eRx is never "integrated with a national system" and never "legally valid" without written confirmation; HMAC attestation is not a legal signature; controlled-drug eRx stays blocked; no AI auto-signing, auto-prescribing or autonomous clinical clearance.
6. No PHI or secrets in general events, logs, analytics or AI prompts. Arabic and English with RTL everywhere.
7. Brand: Kiorex mark per `_brand/KIOREX_LOGO_SPEC_v2.md` verbatim; Kiorly marks unchanged (`_brand/scripts/kiorly-guard.cjs`).
8. No deploy, no `tofu apply`, no AWS or DNS change, no paid resource, no flag enablement without the founder's explicit say-so. **Never touch Dr Ahmed's live data**; never run destructive tests against the live Clinic or shared databases.
9. Git: Conventional Commits; end messages with the Co-Authored-By line your session gives; never force-push; fetch and rebase before every push; merge founder commits, never discard them. ADR numbers only via `scripts/adr-new.sh "title"` and `--check`.

**Founder-only items** (stop and ask): production credentials, domains, store accounts, PSP onboarding, KMS key and signing, real-money modes, counsel and clinical sign-offs, marking a launch gate satisfied, the Dr Ahmed gate rollout (OFF, WARN, ENFORCE), the Passport MFA switch, prices and legal wording, deletions, promoting an environment, Huawei account decisions.

## 10. Pitfalls that have cost time
- **Clinic**: a push to `main` deploys to the live pilot unless the message carries `[skip ci]`; always add `[skip ci]` unless the founder says deploy, and never touch ports, CI workflows or infra files in such a push. **Every Clinic change goes to both `kiorex` and `main`.** Migrations are additive and backward compatible (expand and contract). Two Clinic checkouts exist; check `git branch` and `git status` before editing and never run the founder's ports.
- Push kiorex-v2 repos freely except Clinic `main` as above; where other sessions are working, `git fetch` and rebase first.
- Local checkouts lag remotes, so stale code can look like a bug. `dist*`, `generated` and `.claude/worktrees` folders create scan noise.
- No `;` inside Mermaid sequence notes (breaks rendering). Verify with `node _docs/pdf/check-mermaid.mjs <file>`; rebuild PDFs with `cd _docs/pdf && node handbook.mjs --doc HB-0N`.
- Event names such as `COMPLETED`, `CHECKED_IN`, `NO_SHOW` are generic status words: text search for producers and consumers is ambiguous.
- Never add a second payment, patient, booking, notification or marketplace implementation; use the shared engine or record an ADR.
- Treat everything committed as public-grade: demo passwords and real data never go in git (the private register is the git-ignored `_private/`).

## 11. Open gaps and next steps (full list: `platform/traceability/gap-list.json`)
P0: (1) Lab report corrections do not reach the Clinic by event (G-P0-01); (2) consent revocation is not published, `PatientConsentRevoked` has no emission site (G-P0-02); (3) Clinic-originated `WAITLIST_OFFER` has no Kiorex handler (G-P0-03); (4) Phase 0 gates D, F, G (G-P0-04). P1: contracts pin drift, 17 contract-only events, producer metadata, duplicated outbox/audit/flag-gate copies, uniform idempotent inbox and DLQ replay, failure-path coverage, identity adoption in the other products, Radiology and Dental deployment evidence. Open work by owner (founder, counsel, vendors, SRE): `_docs/LAUNCH_PREPARATION_GUIDE.md`, handbook 09 and 10. Active sessions at audit time: Phase 0 engine children wiring provider ports, and a test pass on the 29 untested engines; do not rewrite their files.

## 12. Decisions and sessions log (newest first; details in the files named)
- 1 Dec 2026: 50-engine evidence audit and traceability registries (`platform/traceability`); handbook consolidated to 12 documents; Radiology and Dental completion (`_docs/radiology/RAD_STATUS.md`, `_docs/dental/DENTAL_STATUS.md`); Dental Phase 0 in `kiorly-radiology` (ADR-095); this handoff rewritten.
- 30 Nov 2026: three-layer architecture (ADR-074, ADR-096); shared engines (ADR-099, ADR-100); patient identity engine (ADR-097); eRx: all flags OFF, no key, validity configurable (default 14 days), `erx-core` in its own repo, AWS for test and Huawei Egypt for production; channel configuration layer (secret refs; Stripe, KiorexPay, SMTP); provider adapters merged with flags off (`_docs/phase0/PROVIDER_ADAPTERS.md`); Phase 0 programme and verdict (`_docs/phase0/`).
- 27 to 28 Nov 2026: environment ladder and OpenTofu with an aws|huawei switch (ADR-059); kx-test applied; Passport dual sign-in (ADR-061); plan prices with a second approver; Kiorly-only roles (ADR-062); an organisation belongs to its country for life.
- 26 Nov 2026: commission and funds-flow direction (two-way visibility, bank-only payouts, cash via settlement, counsel gate stays). 23 Nov: staff app name is plain "Kiorly".
- 19 to 25 Nov 2026: no tax-authority reporting (ADR-011); mocked providers (FD-04); Nurse is an edition (ADR-031); Growth engine phases built locally (marketing launch-locked until counsel signs).
- Standing convention: after a test pass, right-size the kx-test environment; the full architecture is only for Huawei Egypt.

## 13. Where things are
`CLAUDE.md` (permanent rules, brand, local environment), `AGENTS.md` (pointer), `README.md`, `INTEGRATION.md`, `TEST_GUIDE.md`, `DEMO_DATA.md`, `TEST_DATA.md`; `_docs/handbook/` (overview, architecture atlas, engines and verticals with the generated engine usage and flow map, environments, security and compliance, provider configs, mobile, operations and cost, launch and founder actions, Phase 0, SEO and growth, decisions index); `_docs/adr/`; `_docs/phase0/`; `_docs/lab|radiology|dental|erx|identity/`; `_docs/pdf/published/` (five handbook PDFs); `infra/tofu/` (OpenTofu, `RUNBOOK.md`, `DEPLOY_LOG.md`); `e2e/`; `platform/` (registry, engines, governance tests, `traceability/`); `_brand/`; `scripts/` (`push-all.sh`, `adr-new.sh`).

Refresh protocol: when a session finishes, update sections 2, 7, 11 and 12 and nothing else; rebuild the registries (`platform/traceability/README.md`), run `cd platform && npm test`, then fetch, rebase and push.
