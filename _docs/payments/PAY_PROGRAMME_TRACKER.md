# Kiorly Pay programme tracker

Mandate: `KIORLY_PAY_MANDATE.md`. Baseline: `PAYMENTS_AUDIT_2026-12-03.md`. Every workstream updates its own section here after each pushed step: commit, tests run, result, blockers. Fetch and rebase before editing; edit only your own section and the shared tables' rows you own.

Rules for every workstream:
- Work in your own git worktree (`git worktree add ../_wt/<name> origin/main` or the repo's `_wt/`). Other agents share the main checkouts.
- Push to `main` with `[skip ci]` after each green step; fetch and rebase first; never force-push. Clinic changes go to both `kiorex` and `main` (main only with `[skip ci]`).
- Additive migrations. New behaviour behind flags that default off. No real credentials, no real provider calls unless a sandbox secret reference resolves; never fabricate a sandbox result.
- No deploys, no `tofu apply`, no paid resources, no real payouts, no live mode.
- Evidence labels: VERIFIED_IMPLEMENTED, PARTIALLY_IMPLEMENTED, FIXTURE_TESTED, SIMULATED, SANDBOX_VERIFIED, PRODUCTION_VERIFIED, BLOCKED_EXTERNAL, NOT_IMPLEMENTED, UNSUPPORTED.
- Commit trailer: `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

## Workstreams and ownership

| WS | Name | Owns (files and repos) | Depends on | Status |
|---|---|---|---|---|
| WS1 | Provider Adapter SDK and contracts | `kiorex-pay-contract` (to 1.0.0): capability ports, manifest schema, SDK utilities, money (ISO 4217), error and failure classes, contract test kit, scaffold generator, synthetic reference provider, product client SDK types; the only home of vendor wire formats (Paymob, Fawry, Stripe). Payment schemas and OpenAPI in `kiorex-contracts`. Version policy and CI drift check. | none | 1.0.0 pushed 3 Dec (consumers re-vendor: WS2, WS5) |
| WS2 | Orchestration core and control plane | `kiorex-platform/apps/api/src/pay`, `commissions`, payment Prisma models and migrations: Phase 0 evidence matrix, canonical model, provider registry, capability registry, control plane, routing and safe failover, webhook inbox, ledger immutability, payouts and saved methods (orchestration side), provider lifecycle, merchants and legal entities, unified product payment API, G9, G10, second provider adapter, acceptance scenarios A-J, load test, payment metrics | WS1 ports | started 3 Dec |
| WS3 | Tax documents | Tax document port and adapters: Egypt ETA e-receipt and e-invoice (billing owner E29 in the Clinic, commission invoices in the platform), ZATCA and UAE adapters prepared from official specs, Arabic financial documents (G22) | WS1 for shared types only | started 3 Dec |
| WS4 | Cloud secrets, security, ops evidence | Secret store port in `kiorex-engines` (AWS Secrets Manager, Huawei Cloud CSMS, local), Huawei KMS/CSMS IaC module in `infra` (no apply), payment dashboards and alert definitions, PCI readiness pack, threat model, security architecture, scenario J | none | started 3 Dec |
| WS5 | Product migrations | Clinic `billing-platform/payment-gateways`, `billing/pay`, subscriptions charge; Pharmacy and Lab `providers/payment-provider.ts`, `subscription/billing.port.ts`; Radiology and Dental online payments; patient web and app checkout actions. Products become clients of the WS2 product API. | WS1 client SDK, WS2 product API | queued |
| WS6 | Payment Control Center | ops console pages over WS2 APIs (executive, providers, countries, merchants, routing, financial ops, governance) | WS2 APIs, role dashboards session | queued |
| WS7 | Documentation set, founder checklist, final maturity assessment | `_docs/payments/*` (36 documents per mandate section 42), Drive copies | all | queued |

## Gap traceability (G1-G23)

| Gap | Owner | Status | Evidence |
|---|---|---|---|
| G1 four adapter interfaces | WS1, WS2, WS5 | WS1 done; WS2, WS5 open | pay-contract 1.0.0 `ports.ts`: 26 capability ports replace the four interfaces; WS2/WS5 migrate consumers |
| G2 three Paymob copies | WS1, WS2, WS5 | WS1 done; WS2, WS5 open | Paymob, Fawry and Stripe wire code live only in pay-contract `/psp-vendors` (platform's newer copies adopted). Revalidated: the Clinic also has a mock-shaped `paymob.gateway.ts` (sha256 over the raw body, not Paymob's HMAC) to retire (WS5) |
| G3 payout ports | WS1, WS2 | WS1 port done; WS2 open | `PayoutPort` + `PAYOUT_MACHINE` (SUBMITTED is not receipt); SIMULATED in kxref; real payouts need approval |
| G4 saved-card charging | WS1, WS2, WS5 | WS1 contract done; WS2, WS5 open | `SavedMethodPort`, `TokenChargePort` (CIT/MIT), `RecurringPort`, `canChargeToken`, `reEnrolmentPlan`; no vendor token API wired (Paymob declared unsupported with reason) |
| G5 Radiology and Dental online payments | WS5 | open | |
| G6 Egypt ETA | WS3 | open | |
| G7 version drift | WS1 | WS1 tooling done; consumers open | pay-contract 1.0.0 (tag v1.0.0), `kiorly-pay-compat` drift check (workspace and consumer CI), `npm run api:check` breaking-change gate; today 4 consumers INCOMPATIBLE (0.x), Radiology/Dental MISSING until WS2/WS5 re-vendor |
| G8 dispute notifications | WS2 | open | |
| G9 capture at confirmation | WS2 | open | |
| G10 deposit checkout routing | WS2 | open | |
| G11 terminal abstraction | WS1 | WS1 port done; adapters BLOCKED_EXTERNAL | `TerminalPort` (push, status, cancel), SIMULATED in kxref; no terminal vendor docs or device |
| G12 Apple Pay, Google Pay | WS1, WS2 | WS1 catalogue done; WS2 open | method ids `wallet.apple_pay`/`wallet.google_pay` (branding required), `WalletPort`, `mobile_sdk_init` action; Stripe manifest lists them (FIXTURE_TESTED); no Egypt PSP enablement verified |
| G13 vendor QR | WS1 | WS1 port done; adapters BLOCKED_EXTERNAL | `QrPort` (kind PROVIDER vs LINK), `qr.instapay`/`qr.meeza` in the catalogue; no official vendor QR API access |
| G14 sandbox contract testing | WS1, WS2 | WS1 kit done; sandbox runs BLOCKED_EXTERNAL | `@kiorex/pay-contract/testkit`: 33 checks (PASS/FAIL/UNSUPPORTED/NOT_EXERCISED), webhook simulator, fixtures; the same driver runs in SANDBOX mode when secret refs resolve; reference passes 33/33 |
| G15 Huawei secrets | WS4 | in progress: engine and IaC done, WS2 adoption pending | engines 0.11.1 secretStore (FIXTURE_TESTED); `infra/tofu/modules/payment_secrets` (validated) |
| G16 ledger immutability (P0) | WS2 | open | |
| G17 PCI evidence | WS4 | readiness pack written; SAQ BLOCKED_EXTERNAL (merchant model, acquirer/QSA) | `_docs/payments/PAY_PCI_READINESS.md` |
| G18 Saudi and UAE acquiring extensibility | WS1, WS2 | WS1 contract ready; WS2 open | mada, SAR/AED/KWD exponents, country fields in manifests; no Gulf acquirer adapter (no access) |
| G19 Gulf local methods | WS1 | WS1 catalogue ready; adapters BLOCKED_EXTERNAL | `card.mada`, `cash_reference.sadad`, Gulf BNPL ids in the method catalogue |
| G20 ZATCA and UAE e-invoicing | WS3 | open | |
| G21 BNPL abstraction | WS1 | WS1 port done; adapters BLOCKED_EXTERNAL | `BnplPort` (eligibility, checkout), `bnpl.valu`/`tabby`/`tamara` ids; SIMULATED in kxref |
| G22 Arabic financial documents | WS3 | open | |
| G23 marketplace split settlement | WS2, counsel | open | |

## Acceptance scenarios (mandate section 37)

| Scenario | Owner | Result | Evidence |
|---|---|---|---|
| A add a provider | WS2 | pending | |
| B switch providers by config | WS2 | pending | |
| C disable a provider, history serviceable | WS2 | pending | |
| D add a country by config | WS2 | pending | |
| E merchant-specific accounts and isolation | WS2 | pending | |
| F outage and unknown outcome, no double charge | WS2 | pending | |
| G invalid config rejected or rolled back | WS2 | pending | |
| H financial integrity | WS2 | pending | |
| I drain and retire | WS2 | pending | |
| J cloud portability | WS4 | PARTIAL (FIXTURE_TESTED): J1-J4 pass, 4 open couplings owned by WS2 | `_docs/payments/PAY_SCENARIO_J_EVIDENCE.md`, `platform/ops/results/pay-scenario-j.json` |

## External blockers and founder actions
Collected here by every workstream; WS7 turns them into the founder checklist.
- WS1: real sandbox runs for Paymob, Fawry and Stripe test mode need sandbox accounts, then secret references (`kiorex-pay-contract/docs/PROVIDER_ONBOARDING.md` section 3); until then every vendor capability stays FIXTURE_TESTED. Terminal (G11), vendor QR (G13), BNPL (G21) and Gulf acquirers (G18, G19) need official API access before any adapter.

## Workstream logs
### WS1
- 3 Dec, revalidation at the origin tips (platform 995324c3, Clinic kiorex 32727ced / main 18fd4043, Pharmacy c7c17df, Lab 13823ed, Radiology a407f75, pay-contract 243b3d1, contracts c90fa2c). G7 confirmed: platform and Clinic pin 0.1.0, Pharmacy and Lab 0.2.0, Radiology/Dental none. G2 confirmed and wider: platform `common/providers/vendors/paymob.ts` (newest), Clinic `common/vendors/paymob.ts` (older copy), pay-contract 0.2.0, plus the Clinic's mock-shaped `payment-gateways/paymob.gateway.ts`. Stripe wire code only in the platform. New finding: Pharmacy and Lab on 0.2.0 trusted Paymob's unsigned `merchant_order_id` (`vendor-kit.ts` `reference: e.paymentId`).
- 3 Dec, step 1, kiorex-pay-contract `main` a6f04f4, tag `v1.0.0` (133 tests; `npm run verify` green; tarball checked in CJS and ESM): 26 capability ports; provider manifest (type, validator, conformance, JSON Schema `schemas/provider-manifest.v1.schema.json`); capability eligibility; canonical domain and state machines (`PaymentAttemptRecord`, `RoutingDecision`); failure classes with policy and `classifyFailure`; ISO 4217 money (exponents 0/2/3/4, BigInt rounding, largest-remainder allocation, fees); saved methods, CIT/MIT and mandates; method catalogue and checkout actions; `/sdk` (transport with safe retries, auth and secret refs, signatures with rotation and replay guard, rate limit, redaction, correlation); `/psp-vendors` as the single home (the platform's Paymob and Fawry, Stripe added, vendor manifests FIXTURE_TESTED); `/reference` kxref implementing every port (SIMULATED only, for scenario A); `/testkit` (33-check contract kit with negative tests proving it catches broken adapters, webhook simulator for kxref/Paymob/Fawry/Stripe, deterministic fixtures); `/client` (product API client, signer `signControlPlaneRequest`, base `/api/v1/kiorly-pay/v1`); bins `kiorly-pay-scaffold` and `kiorly-pay-compat`; `npm run api:check`; docs `PROVIDER_ONBOARDING.md`, `VERSIONING.md`, CHANGELOG. Breaking for 0.2.0 users: `parsePaymobCallback` no longer sets `paymentId` from the unsigned field; Fawry amounts are exact. Evidence: FIXTURE_TESTED and SIMULATED only.
- 3 Dec, step 2, kiorex-contracts `main` 50271a5 (1.46.0, additive, 583 tests): `openapi/kiorly-pay.v1.openapi.json` (generated, shape agreed with WS2), `KiorlyPayApi` types, events `PaymentIntentStatusChanged` and `PaymentRefundStatusChanged` (integer minor amounts, NO_PATIENT_REFERENCE).
- Hand-over for WS2 and WS5 (consumer re-vendoring, re-exports, the `paymentId` fix, CI drift step): shared notes `kiorly-pay-ws1-handover.md`.
- Open for WS1: move a second provider's wire format into `/psp-vendors` when WS2 picks one with official docs; a workspace-level CI job running `compat-check.mjs --workspace` (needs all siblings checked out in one job).
### WS2
- 3 Dec: Phase 0 evidence matrix `_docs/payments/EVIDENCE_MATRIX.md` (all G1-G23 checked again at the origin tips; four new P0 findings: webhook failure deletes its receipt, provider call inside the DB transaction, ledger balance not per currency, ledger rows deleted by a test and the demo seed). Product API shape agreed with WS1: `/api/v1/kiorly-pay/v1`, product-key HMAC. Worktree `kiorex-platform/_wt/pay-ws2` (branch pay/ws2).
### WS3
### WS4
- 3 Dec, step 1 (G15): cloud-neutral secret store in `@kiorex/engines` 0.11.0 (`platform/engines/secret-store.ts`, export `secretStore`). Port `SecretStorePort`; adapters AWS Secrets Manager (SigV4 over injected transport), Huawei Cloud CSMS (ShowSecretVersion `GET /v1/{project_id}/secrets/{name}/versions/latest`, X-Auth-Token, per support.huaweicloud.com api-dew, read 3 Dec), local dev store, env store. Neutral references `secret:/kiorex/<env>/<purpose>` (bare paths too) resolve through the store bound by `SECRET_STORE`; pinned `aws-sm:` / `huawei-csms:` still parse (superset of kiorex-platform `channel-config/secret-ref.ts`). Cache with TTL capped by store expiry; rotation events, `invalidate`, current+previous for webhook verification; `SecretHandle` redacts in String/JSON/inspect; fail closed (missing, backend error, expired, wrong environment, local store in production, CSMS name > 64). Tests: `platform/test/secret-store.test.ts` 12/12 pass; platform suite 207/217 pass, the 3 failures are pre-existing product drift (kiorly-lab baseline, Clinic push/sigv4 copies, registry snapshot), none in the engines. Tarball `kiorex-engines/kiorex-engines-0.11.0.tgz`. Evidence: FIXTURE_TESTED (no real AWS or Huawei call). Huawei CSMS endpoint host is not defaulted: founder verifies it on the official Regions and Endpoints page.
- 3 Dec, step 2 (G15 integration): proposal sent to WS2 pay-core (shared notes `ws4-secret-store-integration-for-pay-core.md`): vendor engines, one boot resolver bound by `SECRET_STORE`, PSP_SECRETS as neutral `secret:` refs, `resolveForVerification` for webhook HMACs, `assertAll` readiness gate, `channel-config/secret-ref.ts` re-exports `secretStore`. WS4 does not edit pay code. Awaiting WS2 answer.
- 3 Dec, step 3 (G15 IaC), commit f7ec71c: `infra/tofu/modules/payment_secrets/{aws,huawei}` (dedicated KMS key with rotation, one container per PSP purpose, read-only policy, optional CSMS events to SMN), names identical to the engine's, `tofu validate` OK for both modules and both examples (huaweicloud 1.101.0 schema checked). Never applied, not wired into `modules/stack`. Engines 0.11.1: `__UNSET__` container value = NOT_FOUND. UNVERIFIED: Huawei Egypt region, CSMS endpoint host, IAM action names, CSMS event type names (founder).
- 3 Dec, steps 4-5 (mandate 38, G17): observability as code `platform/observability/payments` (24 metrics with bounded labels, 19 alerts covering all 11 mandate-38 classes, 4 dashboards; generated Prometheus rules, Grafana JSON, METRICS.md; not deployed; emitters are WS2). Test `platform/test/pay-observability.test.ts` 6/6 (metrics defined, labels declared and privacy-safe, every class covered, runbook anchors resolve, generated files current). Docs: `PAY_SECURITY_ARCHITECTURE.md`, `PAY_THREAT_MODEL.md` (STRIDE, 25 threats, top 6 to close before live cards), `PAY_PCI_READINESS.md` (scope, redirect data flow, acquirer/QSA questions; SAQ not assumed: merchant-of-record vs service-provider decides SAQ A vs SAQ D-SP/ROC; A-EP if embedded fields), `PAY_INCIDENT_RUNBOOK.md`, `PAY_SECRET_ROTATION_RUNBOOK.md`, `PAY_DR_RUNBOOK.md`.
- 3 Dec, step 6 (scenario J): `platform/test/pay-cloud-portability.test.ts` (J1 no AWS SDK/endpoint/signing/ARN/pinned ref in 75 provider-execution files; J2 16 neutral PSP references with containers on both clouds; J3 one configuration resolves through AWS, Huawei and local with wire-level fakes; J4 identical IaC interface and host secret contract on both clouds; J5 ratchet of open couplings). Result PARTIAL: J-OPEN-1 platform resolver treats bare refs as AWS, J-OPEN-2 pay reads secrets from process.env without a resolver, J-OPEN-3 'staging' env segment vs test/pilot/prod, J-OPEN-4 PAY_LINK_SECRET outside the catalogue; all WS2, sent to pay-core. Evidence `_docs/payments/PAY_SCENARIO_J_EVIDENCE.md`.
- WS4 founder actions: (1) verify the Huawei Cloud Egypt region and that DEW/CSMS/KMS are offered there; (2) take the CSMS endpoint host from Huawei's Regions and Endpoints page; (3) confirm the CSMS IAM action names and event type names (module variables `csms_read_actions`, `csms_event_types`); (4) decide the merchant model per country with counsel and get the SAQ or ROC requirement from the acquirer in writing; (5) collect provider AOCs; (6) approve RPO 15 min and RTO 4 h for payments; (7) assign named owners to the alert roles; (8) apply `payment_secrets` (paid, human) and put values per `PAY_SECRET_ROTATION_RUNBOOK.md`; (9) ASV contract if the SAQ requires scans.
- WS4 follow-ups: CI schedule for gitleaks/semgrep/dependency scans on pay paths; checkout-page script integrity check (PCI gap 3); wire `payment_secrets` into `modules/stack` after review.

### WS5
### WS6
### WS7
