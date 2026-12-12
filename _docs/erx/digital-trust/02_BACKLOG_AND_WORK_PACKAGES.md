# 02 Backlog and work packages

Date 12 Dec 2026. Source: `01_IMPLEMENTATION_MATRIX.md`. Eleven work packages (WP). Each owns a disjoint set of files so they can run in parallel sessions. Anything shared goes through a published interface (below), never by two sessions editing the same file.

## Interfaces fixed up front (so packages do not wait on each other)

| Interface | Owner | Consumers | Shape |
|---|---|---|---|
| `DigitalTrustProvider` port, `SignatureEvidence`, `SignatureAssurance`, `DocumentClass`, provider lifecycle enum | WP1 (workspace `platform/engines/digital-trust-*.ts`) | WP2, WP4, WP7, WP9 | pure TypeScript, no I/O |
| `rx.v2` canonical schema, four state machines (validity, signing, dispensing, fulfilment), `VerificationVerdicts` type | WP2 (`kiorex-erx-core` 0.5.0; repo is legacy-named, package rename is documented migration debt) | WP4, WP5, WP6, WP8, WP11 | pure TypeScript |
| `CountryPolicy` document, `decidePolicy(ctx)` (fail closed), operating modes | WP7 (workspace `platform/engines/country-policy-*.ts`) | WP1, WP2, WP4, WP5, WP9 | pure TypeScript |
| `DispensingEntitlement` ledger API (reserve, commit, release, correct; idempotency key) | WP5 (Platform verification-gateway bounded context + Pharmacy client) | WP4, WP11 | signed REST, contract in `kiorex-contracts` additive |

Until an upstream package publishes, a downstream package codes against the interface above and its own fixture, and says so in its PR.

## Packages

| WP | Name | Repos and paths it owns | Depends on | Starts with | Safe-now output |
|---|---|---|---|---|---|
| **WP1** | Digital Trust Engine + provider adapter + mock provider | workspace `platform/engines/digital-trust-*.ts`, `platform/test/digital-trust-*.test.ts`, `_docs/erx/digital-trust/trust-engine/` | none | types, lifecycle, mock provider, router, evidence record, verifier lattice | engine + mock + contract tests; no real provider |
| **WP2** | e-Prescription state machines, data model, signed-content binding | `kiorex-erx-core/src/*` (0.5.0), Clinic additive migrations and `clinical/rx-*` | WP1 types (soft) | four state machines, `rx.v2`, revocation, signing session in Clinic | all behind OFF flags; v1 snapshots still verify |
| **WP3** | Clinical safety, medication knowledge, AI guard | Clinic `clinical/*safety*`, `drug-*`, workspace `platform/engines/safety-rules.ts`, `erx-ai-guard.ts` | none | unified severity, override evidence, UNKNOWN-not-clear rule, catalogue provenance | rules stay `UNREVIEWED` (Gate C) |
| **WP4** | Verification gateway + QR + document | Platform `apps/api/src/rx-verify/` (new) and `rx-relay`, Clinic `rx-share*`/`rx-print.ts`, `public-rx-verify-page.tsx` | WP2 types | eight-verdict result, professional level, headers, deterministic PDF | public + professional verify in mock mode |
| **WP5** | Pharmacy workstation, dispensing entitlement, concurrency, delivery gates, substitution | `kiorly-pharmacy/apps/api/src/modules/{prescriptions,dispensing,delivery}`, its web and staff-app rx screens | WP2 types, WP7 (soft) | entitlement ledger, reservation expiry, concurrency tests, workstation screens | closed-network sandbox |
| **WP6** | Doctor and patient UX (AR/EN, RTL, Kiorly design system), messaging templates, adherence | Clinic web `features/prescriptions/*`, Platform web `PrescriptionCard*` and patient wallet, `kiorly` mobile apps rx screens, hub templates | WP4 types | status taxonomy, wallet, QR show, signing status UI | flagged screens |
| **WP7** | Country policy engine, Egypt compliance matrix, national gateway contracts, operating modes | workspace `platform/engines/country-policy-*.ts`, `national-gateway-*.ts`, `_docs/erx/digital-trust/compliance/`, `kiorex-contracts/policy-packs/` additive | none | policy document, effective dating, maker-checker, fail closed, EG fixture (UNVERIFIED), national port + mock | engine and matrix; no government endpoint |
| **WP8** | FHIR | workspace new `platform/engines/fhir-erx-*.ts` (R4 4.0.1), Clinic `fhir/*` extension in a later PR | WP2 types | MedicationRequest, MedicationDispense, DetectedIssue, Provenance, Consent mappers + validator | fixtures |
| **WP9** | Security, threat model, audit, events, admin and ops centres, observability, analytics | `_docs/erx/digital-trust/security/`, `kiorex-contracts/events/` additive, Clinic audit table, Platform ops app pages | WP1, WP2 types | threat model, event catalogue and schemas, audit-chain adoption, ops views | docs + schemas + read-only pages |
| **WP10** | Docs and partner packages | `_docs/erx/digital-trust/{architecture,partners,runbooks,guides}/` | all (reads) | provider comparison, 7 partner packages, runbooks, guides | no approval claims |
| **WP11** | 40 end-to-end scenarios + quality gates | `e2e/test/rx/`, scenario matrix file | all | scenario map 1..40, harness, red where blocked | each scenario green or documented-blocked |

## Backlog (ordered)

P0 foundations (no dependencies): WP1 types and mock, WP7 policy engine, WP2 state machines and `rx.v2`, WP3 unified severity and override evidence, WP9 threat model and event catalogue.
P1 on top: WP4 verification gateway, WP5 entitlement ledger and workstation, WP8 FHIR, WP6 UX, WP10 docs.
P2 last: WP11 scenarios across everything, Gate A evidence, final report.

## Status (updated by the lead)

| WP | State |
|---|---|
| WP1 to WP11 | audit and backlog merged in this PR; sessions started after this merge. Live status lives in the session list and in `03_EXTERNAL_DEPENDENCY_REGISTER.md` for blockers |

## Rules each session follows

1. Read `_docs/LLM_HANDOFF.md`, `AGENT_ONBOARDING_PROMPT.md`, this folder.
2. Own worktree, own branch `etrust/<wp>`; touch only owned paths; rebase on `main` before every push; never force-push.
3. Run that repo's CI steps locally before pushing (workspace: `npm run typecheck`, `npm run test:unit`; Clinic: `npm run typecheck`, `npm run test:unit`, `npm run test:integration -w apps/api` on a private DB and ports 3010/5174; Pharmacy, Platform, erx-core: their own `npm test` and `npm run lint`). Fix forward without weakening tests. Merge on green.
4. Everything new is OFF by default, additive, Kiorly-named, mock providers only, synthetic data only.
5. Clinic changes land on **both** `main` and `kiorex`; use `[skip ci]` unless a deploy is intended.
6. Hand-over note for the lead goes in the shared notes folder `etrust-<wp>-handover.md`, with evidence labels (BUILT, FIXTURE_TESTED, OFF, UNVERIFIED, NEEDS_HUMAN).
