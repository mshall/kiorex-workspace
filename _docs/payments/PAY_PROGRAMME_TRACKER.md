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
| WS3 | Tax documents (narrowed 3 Dec by ADR-011) | Configurable VAT lines, tax registration numbers on documents, Arabic and English financial documents (G22), accountant exports, in `kiorex-platform/apps/api/src/finance-documents`; no tax-authority integration | WS1 for shared types only | done 3 Dec |
| WS4 | Cloud secrets, security, ops evidence | Secret store port in `kiorex-engines` (AWS Secrets Manager, Huawei Cloud CSMS, local), Huawei KMS/CSMS IaC module in `infra` (no apply), payment dashboards and alert definitions, PCI readiness pack, threat model, security architecture, scenario J | none | started 3 Dec |
| WS5 | Product migrations | Clinic `billing-platform/payment-gateways`, `billing/pay`, subscriptions charge; Pharmacy and Lab `providers/payment-provider.ts`, `subscription/billing.port.ts`; Radiology and Dental online payments; patient web and app checkout actions. Products become clients of the WS2 product API. | WS1 client SDK, WS2 product API | queued |
| WS6 | Payment Control Center | ops console pages over WS2 APIs (executive, providers, countries, merchants, routing, financial ops, governance) | WS2 APIs, role dashboards session | queued |
| WS7 | Documentation set, founder checklist, final maturity assessment | `_docs/payments/*` (36 documents per mandate section 42), Drive copies | all | queued |

## Gap traceability (G1-G23)

| Gap | Owner | Status | Evidence |
|---|---|---|---|
| G1 four adapter interfaces | WS1, WS2, WS5 | WS1 done; WS2, WS5 open | pay-contract 1.0.0 `ports.ts`: 26 capability ports replace the four interfaces; WS2/WS5 migrate consumers |
| G2 three Paymob copies | WS1, WS2, WS5 | WS1 done; WS2 done (platform re-exports `/psp-vendors` of pay-contract 1.0.0; vendored 1.0.0); WS5 open (Clinic gateway) | Paymob, Fawry and Stripe wire code live only in pay-contract `/psp-vendors` (platform's newer copies adopted). Revalidated: the Clinic also has a mock-shaped `paymob.gateway.ts` (sha256 over the raw body, not Paymob's HMAC) to retire (WS5) |
| G3 payout ports | WS1, WS2 | WS1 port done; WS2 SIMULATED (flag KX_PAY_PAYOUT_LIFECYCLE): full state machine, two-person approve/submit, payout-file rail, in-transit ledger; real rail BLOCKED_EXTERNAL (bank layout LG-INT-PAY-14, counsel) | `PayoutPort` + `PAYOUT_MACHINE` (SUBMITTED is not receipt); SIMULATED in kxref; real payouts need approval |
| G4 saved-card charging | WS1, WS2, WS5 | WS1 contract done; WS2 SIMULATED: charge orchestration `6b87f590` (product API saved-methods, CIT/MIT with consent, never failed over); was model only (`PaymentMethodToken`: provider-account-bound, no PAN, MIT needs recorded consent by DB CHECK; `CommissionSavedMethod.methodTokenId` link); token charge execution open (no vendor token API verified); WS5 open | `SavedMethodPort`, `TokenChargePort` (CIT/MIT), `RecurringPort`, `canChargeToken`, `reEnrolmentPlan`; no vendor token API wired (Paymob declared unsupported with reason) |
| G5 Radiology and Dental online payments | WS5 | open | |
| G6 Egypt ETA | WS3 | UNSUPPORTED by founder decision (ADR-011, reaffirmed 3 Dec 2026): providers handle their own tax; guards stay | ADR-011 note in `_docs/rev23/KX-01_Decision_Log_ADRs.md`; audit corrected |
| G7 version drift | WS1 | WS1 tooling done; consumers open | pay-contract 1.0.0 (tag v1.0.0), `kiorly-pay-compat` drift check (workspace and consumer CI), `npm run api:check` breaking-change gate; today 4 consumers INCOMPATIBLE (0.x), Radiology/Dental MISSING until WS2/WS5 re-vendor |
| G8 dispute notifications | WS2 | PARTIALLY_IMPLEMENTED: intake by webhook, settlement line or manual entry, with source, evidence, liability, deadlines; Paymob and Fawry notice formats BLOCKED_EXTERNAL (LG-INT-PAY-6) | `test/pay-payouts-disputes.int.spec.ts` |
| G9 capture at confirmation | WS2 | FIXTURE_TESTED (flag KX_PAY_CAPTURE_ON_CONFIRM): booking confirmation queues one capture per authorised deposit; product API capture endpoint | `test/pay-g9-g10.int.spec.ts` |
| G10 deposit checkout routing | WS2 | FIXTURE_TESTED (flag KX_PAY_DEPOSIT_ROUTING): deposit PSPs ordered by organisation preference and success, blocked PSPs never offered | `test/pay-g9-g10.int.spec.ts` |
| G11 terminal abstraction | WS1 | WS1 port done; adapters BLOCKED_EXTERNAL | `TerminalPort` (push, status, cancel), SIMULATED in kxref; no terminal vendor docs or device |
| G12 Apple Pay, Google Pay | WS1, WS2 | WS1 catalogue done; WS2 open | method ids `wallet.apple_pay`/`wallet.google_pay` (branding required), `WalletPort`, `mobile_sdk_init` action; Stripe manifest lists them (FIXTURE_TESTED); no Egypt PSP enablement verified |
| G13 vendor QR | WS1 | WS1 port done; adapters BLOCKED_EXTERNAL | `QrPort` (kind PROVIDER vs LINK), `qr.instapay`/`qr.meeza` in the catalogue; no official vendor QR API access |
| G14 sandbox contract testing | WS1, WS2 | WS1 kit done; WS2: Kashier adapter FIXTURE_TESTED against the documentation's test vector; sandbox runs BLOCKED_EXTERNAL | `@kiorex/pay-contract/testkit`: 33 checks (PASS/FAIL/UNSUPPORTED/NOT_EXERCISED), webhook simulator, fixtures; the same driver runs in SANDBOX mode when secret refs resolve; reference passes 33/33 |
| G15 Huawei secrets | WS4 | engine adopted by pay (FIXTURE_TESTED); Huawei endpoint, region and IAM names BLOCKED_EXTERNAL (founder); IaC not applied | engines 0.11.1 secretStore; kiorex-platform 47203bba; `infra/tofu/modules/payment_secrets` (validated) |
| G16 ledger immutability (P0) | WS2 | VERIFIED_IMPLEMENTED (private DB): UPDATE/DELETE refused by triggers, reversals only, balance per currency | migration `20270506091500`, `test/pay-ledger-immutable.int.spec.ts` |
| G17 PCI evidence | WS4 | readiness pack written; SAQ BLOCKED_EXTERNAL (merchant model, acquirer/QSA) | `_docs/payments/PAY_PCI_READINESS.md` |
| G18 Saudi and UAE acquiring extensibility | WS1, WS2 | WS1 contract ready; WS2 ready by configuration (country payment profiles, legal entities, per-currency ledger, three-decimal currencies; scenario D); no Gulf acquirer adapter (no access) | mada, SAR/AED/KWD exponents, country fields in manifests; no Gulf acquirer adapter (no access) |
| G19 Gulf local methods | WS1 | WS1 catalogue ready; adapters BLOCKED_EXTERNAL | `card.mada`, `cash_reference.sadad`, Gulf BNPL ids in the method catalogue |
| G20 ZATCA and UAE e-invoicing | WS3 | UNSUPPORTED by founder decision (ADR-011, reaffirmed 3 Dec 2026) | as G6 |
| G21 BNPL abstraction | WS1 | WS1 port done; adapters BLOCKED_EXTERNAL | `BnplPort` (eligibility, checkout), `bnpl.valu`/`tabby`/`tamara` ids; SIMULATED in kxref |
| G22 Arabic financial documents | WS3 | FIXTURE_TESTED (unit tests and rendered samples; no DB integration test yet): statements (existing), receipts and commission invoices in EN and AR, issuer, registration and VAT from the control plane, accountant CSV | kiorex-platform 25610692, b8258e28, cb67ea8c, 2632d396 |
| G23 marketplace split settlement | WS2, counsel | BLOCKED_EXTERNAL (counsel): MARKETPLACE_SPLIT cannot be production-approved in the control plane; operating models kept apart in the ledger | `orchestration/control-plane.ts` |

## Acceptance scenarios (mandate section 37)

| Scenario | Owner | Result | Evidence |
|---|---|---|---|
| A add a provider | WS2 | PASS (SIMULATED) | `kiorex-platform/apps/api/test/pay-scenarios.int.spec.ts` A: synthetic provider added by adapter + approved config only; payments, refund, webhook served; no product, booking, order or ledger change |
| B switch providers by config | WS2 | PASS (SIMULATED) | `kiorex-platform/apps/api/test/pay-scenarios.int.spec.ts` B: new routing version, no redeploy; old payment refunded at its original provider |
| C disable a provider, history serviceable | WS2 | PASS (SIMULATED) | `kiorex-platform/apps/api/test/pay-scenarios.int.spec.ts` C: DISABLED account takes no new payments; refund, dispute webhook, reconciliation still work |
| D add a country by config | WS2 | PASS (SIMULATED) | `kiorex-platform/apps/api/test/pay-scenarios.int.spec.ts` D: synthetic KW profile, KWD three-decimal amounts in integer minor units, ledger per currency |
| E merchant-specific accounts and isolation | WS2 | PASS (SIMULATED) | `kiorex-platform/apps/api/test/pay-scenarios.int.spec.ts` E: two merchants, two accounts, cross-tenant and cross-product reads 404/403, STANDALONE book separate, distinct secret refs |
| F outage and unknown outcome, no double charge | WS2 | PASS (SIMULATED) | `kiorex-platform/apps/api/test/pay-scenarios.int.spec.ts` F: timeout and 5xx = UNKNOWN, never failed over; resolved only by the original account; a pre-acting refusal fails over, a decline does not; capture posted once |
| G invalid config rejected or rolled back | WS2 | PASS (SIMULATED) | `kiorex-platform/apps/api/test/pay-scenarios.int.spec.ts` G: invalid or secret-bearing documents refused, maker cannot approve, LIVE without certification refused, no-route 422 with nothing sent, rollback through approval, kill switch two-person lift, last-known-good |
| H financial integrity | WS2 | PASS (SIMULATED) | `kiorex-platform/apps/api/test/pay-scenarios.int.spec.ts` H + `pay-ledger-immutable`, `pay-payouts-disputes`: per-currency balance, idempotent refunds, 5 parallel refunds -> 2 accepted, duplicate captures posted once, append-only ledger. Commission postings covered by the existing commission suites |
| I drain and retire | WS2 | PASS (SIMULATED) | `kiorex-platform/apps/api/test/pay-scenarios.int.spec.ts` I: DRAINING stops new payments, refunds continue; retirement refused while a refund is open; attempt history fixed by trigger; late webhooks recorded |
| J cloud portability | WS4 | PASS (FIXTURE_TESTED): J1-J6 pass at kiorex-platform a399a9ac, no open coupling | `_docs/payments/PAY_SCENARIO_J_EVIDENCE.md`, `platform/ops/results/pay-scenario-j.json` |

## External blockers and founder actions
Collected here by every workstream; WS7 turns them into the founder checklist.
- WS1: real sandbox runs for Paymob, Fawry and Stripe test mode need sandbox accounts, then secret references (`kiorex-pay-contract/docs/PROVIDER_ONBOARDING.md` section 3); until then every vendor capability stays FIXTURE_TESTED. Terminal (G11), vendor QR (G13), BNPL (G21) and Gulf acquirers (G18, G19) need official API access before any adapter.

- WS3: (1) DECIDED 3 Dec: ADR-011 stands ("starting with Egypt, any healthcare provider is responsible to provide their own tax. We don't integrate with the Egyptian tax authority."). (2) Optional, for Kiorex's own books only: ask a licensed Egyptian tax adviser whether Kiorex's B2B commission invoices fall under its own e-invoice duty once registered (`EGYPT_TAX_DOCUMENT_SCOPE.md` question 8); provider questions are the providers' own. (3) Kiorex legal entity name (EN, AR) and tax registration number, and whether a VAT line belongs on commission invoices (LG-COM VAT); once known, enter them in the Pay control plane (legal entity + the country profile's `platformLegalEntityId`, maker-checker), no code change.

## Workstream logs
### WS1
- 3 Dec, revalidation at the origin tips (platform 995324c3, Clinic kiorex 32727ced / main 18fd4043, Pharmacy c7c17df, Lab 13823ed, Radiology a407f75, pay-contract 243b3d1, contracts c90fa2c). G7 confirmed: platform and Clinic pin 0.1.0, Pharmacy and Lab 0.2.0, Radiology/Dental none. G2 confirmed and wider: platform `common/providers/vendors/paymob.ts` (newest), Clinic `common/vendors/paymob.ts` (older copy), pay-contract 0.2.0, plus the Clinic's mock-shaped `payment-gateways/paymob.gateway.ts`. Stripe wire code only in the platform. New finding: Pharmacy and Lab on 0.2.0 trusted Paymob's unsigned `merchant_order_id` (`vendor-kit.ts` `reference: e.paymentId`).
- 3 Dec, step 1, kiorex-pay-contract `main` a6f04f4, tag `v1.0.0` (133 tests; `npm run verify` green; tarball checked in CJS and ESM): 26 capability ports; provider manifest (type, validator, conformance, JSON Schema `schemas/provider-manifest.v1.schema.json`); capability eligibility; canonical domain and state machines (`PaymentAttemptRecord`, `RoutingDecision`); failure classes with policy and `classifyFailure`; ISO 4217 money (exponents 0/2/3/4, BigInt rounding, largest-remainder allocation, fees); saved methods, CIT/MIT and mandates; method catalogue and checkout actions; `/sdk` (transport with safe retries, auth and secret refs, signatures with rotation and replay guard, rate limit, redaction, correlation); `/psp-vendors` as the single home (the platform's Paymob and Fawry, Stripe added, vendor manifests FIXTURE_TESTED); `/reference` kxref implementing every port (SIMULATED only, for scenario A); `/testkit` (33-check contract kit with negative tests proving it catches broken adapters, webhook simulator for kxref/Paymob/Fawry/Stripe, deterministic fixtures); `/client` (product API client, signer `signControlPlaneRequest`, base `/api/v1/kiorly-pay/v1`); bins `kiorly-pay-scaffold` and `kiorly-pay-compat`; `npm run api:check`; docs `PROVIDER_ONBOARDING.md`, `VERSIONING.md`, CHANGELOG. Breaking for 0.2.0 users: `parsePaymobCallback` no longer sets `paymentId` from the unsigned field; Fawry amounts are exact. Evidence: FIXTURE_TESTED and SIMULATED only.
- 3 Dec, step 2, kiorex-contracts `main` 50271a5 (1.46.0, additive, 583 tests): `openapi/kiorly-pay.v1.openapi.json` (generated, shape agreed with WS2), `KiorlyPayApi` types, events `PaymentIntentStatusChanged` and `PaymentRefundStatusChanged` (integer minor amounts, NO_PATIENT_REFERENCE).
- Hand-over for WS2 and WS5 (consumer re-vendoring, re-exports, the `paymentId` fix, CI drift step): shared notes `kiorly-pay-ws1-handover.md`.
- 3 Dec, step 3, after WS2 built the product API: kiorex-contracts `main` d748567 (1.47.0, 583 tests) aligns `openapi/kiorly-pay.v1` with the served routes, bodies and error codes (method as family string, orgId everywhere, attempts, codes per status; saved methods and links marked planned); kiorex-pay-contract `main` a82a5d0 (1.1.0, 134 tests) aligns `./client` the same way. Tag `v1.1.0` was pushed by mistake onto a6f04f4 (the 1.0.0 commit) before the 1.1.0 commit; moving it was refused by the session's safety check, so use `main` a82a5d0 for 1.1.0 until the founder moves the tag.
- 3 Dec, step 4: create body confirmed by WS2. kiorex-contracts `main` 80a35ff (1.48.0, 583 tests) and kiorex-pay-contract `main` 43980e0 (1.2.0, 135 tests): product and returnUrl optional, country and channel added, context/customerRef/expiresAt planned, server id and subject.type patterns. Consumers take pay-contract from `main` 43980e0 (tag v1.1.0 still points at the 1.0.0 commit; tags v1.2.0 not created until the founder decides on the tag fix).
- 3 Dec, tags fixed with the founder's approval: `v1.0.0` a6f04f4, `v1.1.0` a82a5d0 (moved from a6f04f4), `v1.2.0` 43980e0. Consumers vendor 1.2.0.
- Open for WS1: move a second provider's wire format into `/psp-vendors` when WS2 picks one with official docs; a workspace-level CI job running `compat-check.mjs --workspace` (needs all siblings checked out in one job).
### WS2
- 3 Dec, second round. Pushed to kiorex-platform main `2632d396..a399a9ac`, 9 commits, [skip ci].
  - `47203bba`: payment secrets go through `@kiorex/engines` 0.11.1 secretStore (scenario J J-OPEN-1 and J-OPEN-2).
    - A reference must name its store (`secret:` or `env:`); bare and cloud-pinned references are refused; channel-config has no bare-path AWS fallback.
    - Readiness gate per PSP, rotation window, workload credentials in host wiring.
  - `6d643c7b`: pay-contract 1.2.0.
  - `9b258c6a`: a failed payout releases its netted commission (no double deduction).
  - `89dac412`: product callbacks with the contract events PaymentIntentStatusChanged and PaymentRefundStatusChanged.
  - `6b87f590`: G4 saved-method charging (SIMULATED; CIT and MIT with consent; never failed over).
  - `4d4ec527`: environment isolation (mandate section 35).
  - `6dc3ee5d`: merchant onboarding tracked by reference (mandate section 17).
  - `9facb911`: pilot and production refuse real mode without a bound store.
  - `a399a9ac`: OpenAPI and clients regenerated (869 operations).
- Tests:
  - Full integration suite at the secretStore commit (pre-rebase `b4779da4`): 171 suites, 1872 tests, 0 failed.
  - After the rebase: unit 2365 passed and pay/commission/channel/comms/finance/booking/openapi integration suites green.
  - New suites: saved methods 2, product callbacks 2, pay-secrets unit 5, environment and onboarding unit 2.
- Pre-existing failure on main, not WS2: the unit test public-site url-policy fails because the apps/web routes `/imaging`, `/imaging/book/:referralId` and `/dental` have no robots Disallow.
- Scenario J: WS4 pushes J1-J6 (J6 is the strict reference rule, agreed 3 Dec) after `a399a9ac`; KNOWN_OPEN is empty.
- 3 Dec (pushed kiorex-platform main `b8258e28..f6358d36`, 5 commits, all [skip ci]):
  - `485de343`: P0 safety and core.
    - Append-only ledger (G16) with per-currency balance.
    - Durable webhook inbox with DLQ and authorised replay (`KX_PAY_WEBHOOK_INBOX`).
    - Failure classes; no failover after an unknown outcome.
    - Canonical `PaymentAttempt` with fixed history, `PayRoutingDecision`, kill switches, `PaymentMethodToken`.
    - Control plane = growth-config kind `PAY_CONTROL_PLANE` (maker-checker, dry run, last-known-good).
    - Routing engine.
    - Product API `/api/v1/kiorly-pay/v1` (`KX_PAY_ORCHESTRATION`).
    - Operating-model ledger books.
    - Scenarios A-I.
  - `d426fa5b`: pay-contract 1.0.0 vendored; the platform's vendor wire code re-exports `/psp-vendors` (G2).
  - `0211f0d1`:
    - G9 (`KX_PAY_CAPTURE_ON_CONFIRM`) and G10 (`KX_PAY_DEPOSIT_ROUTING`).
    - G3 payout lifecycle with the payout-file rail (`KX_PAY_PAYOUT_LIFECYCLE`) and G8 dispute intake.
    - Kashier adapter (FIXTURE_TESTED, matches the docs' test vector).
    - Metrics (Prometheus) and the load test.
  - `0879bade`: scenario J J-OPEN-3 and J-OPEN-4 closed.
  - `f6358d36`: legal entity nameAr, commission-invoice VAT, platformLegalEntityId (for WS3).
- Tests:
  - Full integration suite at the core commits (pre-rebase `b5967b1f`): 171 suites passed, 1 skipped; 1872 tests passed, 2 skipped, 0 failed.
  - After rebase on `b8258e28`: unit 207 suites, 2344 tests passed (3 skipped); pay, booking, commission, finance, openapi and demo integration suites 23/23, 180 passed.
  - New WS2 suites: scenarios 10, inbox 8, ledger 5, payouts and disputes 3, G9/G10 2, unit (orchestration, failure classes, Kashier) 19.
- Load (SIMULATED, in-process): baseline 167, growth 192, stress 219 payments/s; stress create p95 412 ms; 0 errors, 0 duplicate attempts, ledger balanced. Details in `PAY_LOAD_RESULTS_2026-12-03.md`.
- Docs: `EVIDENCE_MATRIX.md` (section G), `WS2_ORCHESTRATION_CORE.md`, `PAY_METRICS_AND_ALERTS.md`. Workspace check `pay-cloud-portability`: J-OPEN-3 and J-OPEN-4 removed from KNOWN_OPEN, and J1-J5 pass.
- Next for WS2:
  - J-OPEN-1 and J-OPEN-2: secretStore adoption on engines 0.11.1, agreed with WS4.
  - Vendor pay-contract 1.2.0 (main `43980e0`).
  - Execute saved-token charges (G4) once a provider token API is verified.
  - Product callbacks for orchestrated payments (with WS5).
  - Release the commission netting when a payout fails.
- Blockers (BLOCKED_EXTERNAL):
  - Kashier test merchant account and keys.
  - Paymob and Fawry dispute-notice formats (LG-INT-PAY-6).
  - Bank payout file layout (LG-INT-PAY-14).
  - Counsel for split settlement (G23, LG-INT-PAY-19).
- Gate D stays open.
- 3 Dec: Phase 0 evidence matrix `_docs/payments/EVIDENCE_MATRIX.md` (all G1-G23 checked again at the origin tips; four new P0 findings: webhook failure deletes its receipt, provider call inside the DB transaction, ledger balance not per currency, ledger rows deleted by a test and the demo seed). Product API shape agreed with WS1: `/api/v1/kiorly-pay/v1`, product-key HMAC. Worktree `kiorex-platform/_wt/pay-ws2` (branch pay/ws2).
### WS3
- 3 Dec, revalidation (origin tips): Egypt ETA, ZATCA, UAE: no code anywhere; Clinic has only the flag `eta_receipts` (migration 20261116200000). ADR-011 / FD-02 (founder, reaffirmed 19 Nov 2026) forbids any tax-authority integration, and build-failing guards enforce it: Clinic `apps/api/src/compliance/no-tax-authority.node.test.ts`, platform `apps/api/src/no-tax-authority.unit.spec.ts`, Pharmacy `apps/api/src/compliance/no-tax-authority.node.test.ts`, Lab `apps/api/src/no-tax-authority.node.test.ts`, `platform/test/fitness.test.ts` R10. The audit's G6 and G20 missed this; the coordinating session took it to the founder. Allowed and present: tax lines and registration labels in Clinic E29 (`invoices/*`, migration 20261116220000_market_tax_registration_labels, `compliance/post-revenue.ts`); VAT lines and exports in Pharmacy, Lab, Dental. G22 was partly stale: commission statements were already bilingual (`commissions/bilingual-pdf.ts`, embedded `assets/fonts/NotoNaskhArabic-Regular.ttf`, OFL).
- 3 Dec, step 1 (G22), kiorex-platform `main` 25610692: module `apps/api/src/finance-documents`. Routes: `GET pay/intents/:id/receipt.pdf` (patient's own; other patient 404, unpaid 409), `GET admin/commissions/runs/:id/invoice.pdf` (export role), `GET partner/commissions/invoices/:runId` (signed partner, own organisation only). English then Arabic right-to-left, `?lang=en|ar` for one; integer minor units with ISO 4217 exponents; half-up integer tax only when configured, otherwise "not configured"; audited; read-only, so no flag. Additive exports in `commissions-public.ts` and the commissions module (pay-core told). Tests: 24 unit pass (finance-documents 23 + the platform no-tax-authority guard), tsc clean, lint-boundaries clean, OpenAPI and web/ops/mobile clients regenerated (831 operations). Rendered sample PDFs checked by eye: Arabic shaping and direction correct. Evidence: FIXTURE_TESTED (no DB integration test yet).
- 3 Dec, step 2: `_docs/payments/EGYPT_TAX_DOCUMENT_SCOPE.md`, official sources only (ETA, SDK pages, the ETA's translation of VAT Law 67/2016), every point labelled; healthcare and merchant-type mapping; nine adviser questions. No legal claims, not a plan.
- 3 Dec, step 1 fix, kiorex-platform `main` b8258e28: 25610692 broke `module-boundaries.unit.spec.ts` on main (direct import of `policy/policy.calc`, reported by WS2); now through `policy-public`. Full API unit suite 204/204 suites, 2322 tests pass. Issuer and tax registration will be read from WS2's control-plane `legalEntities` (`PayControlPlaneService.inForce().doc`) once it lands; fields requested from WS2: `nameAr`, `commissionInvoiceTax {rateBps, labelEn, labelAr}` (optional).
- 3 Dec, step 3, kiorex-platform `main` cb67ea8c: commission invoices read issuer, Arabic name, tax registration and VAT line from the WS2 control plane (`countryProfiles[market].platformLegalEntityId` -> `legalEntities`, f6358d36); missing or invalid configuration keeps plain "Kiorex" and "tax not configured"; issuer id and rate audited. Full API unit suite 207/207 suites, 2350 tests pass. Founder action (3) is now a control-plane entry (maker-checker), not code.
- 3 Dec, founder decision: ADR-011 reaffirmed, G6 and G20 UNSUPPORTED, guards unchanged. Recorded in `_docs/rev23/KX-01_Decision_Log_ADRs.md` (ADR011 note), `_docs/handbook/12_Decisions_Index.md` (standing decisions), `PAYMENTS_AUDIT_2026-12-03.md` (correction: the audit missed ADR-011; G6, G20, J18, PAY-B07, PAY-B18 are not gaps). Scope narrowed to VAT lines, registration numbers, AR and EN documents, accountant exports.
- 3 Dec, step 4, kiorex-platform `main` 2632d396: accountant CSV `GET admin/commissions/invoices.csv` (export role) and `GET partner/commissions/invoices.csv` (signed partner, own organisation): net, VAT label, rate, amount, total, paid, open, issuer, Arabic name, tax registration; UTF-8 BOM, CRLF, formula injection neutralised; audited. PDF and CSV read the control plane as in force at issue time (`inForce(at)`). Full API unit suite 207/207 suites, 2359 tests pass; OpenAPI and clients regenerated (866 operations, includes WS2's unexported routes from f6358d36).
- **WS3 done 3 Dec.** Left as follow-ups (not blocking): integration test of the five finance-document routes on a private DB; copy- and search-able Arabic text in PDFs needs a ToUnicode map in `bilingual-pdf.ts`, which is vendored from the Clinic copy, so the change goes to both (Clinic `kiorex` and `main` with `[skip ci]`); Kiorex receipts carry no issuer entity yet because `PaymentIntent` has no market. Pharmacy, Lab and Clinic already have VAT lines and exports in their own billing; nothing to add under ADR-011.
### WS4
- 3 Dec, step 1 (G15): cloud-neutral secret store in `@kiorex/engines` 0.11.0 (`platform/engines/secret-store.ts`, export `secretStore`). Port `SecretStorePort`; adapters AWS Secrets Manager (SigV4 over injected transport), Huawei Cloud CSMS (ShowSecretVersion `GET /v1/{project_id}/secrets/{name}/versions/latest`, X-Auth-Token, per support.huaweicloud.com api-dew, read 3 Dec), local dev store, env store. Neutral references `secret:/kiorex/<env>/<purpose>` (bare paths too) resolve through the store bound by `SECRET_STORE`; pinned `aws-sm:` / `huawei-csms:` still parse (superset of kiorex-platform `channel-config/secret-ref.ts`). Cache with TTL capped by store expiry; rotation events, `invalidate`, current+previous for webhook verification; `SecretHandle` redacts in String/JSON/inspect; fail closed (missing, backend error, expired, wrong environment, local store in production, CSMS name > 64). Tests: `platform/test/secret-store.test.ts` 12/12 pass; platform suite 207/217 pass, the 3 failures are pre-existing product drift (kiorly-lab baseline, Clinic push/sigv4 copies, registry snapshot), none in the engines. Tarball `kiorex-engines/kiorex-engines-0.11.0.tgz`. Evidence: FIXTURE_TESTED (no real AWS or Huawei call). Huawei CSMS endpoint host is not defaulted: founder verifies it on the official Regions and Endpoints page.
- 3 Dec, step 2 (G15 integration): proposal sent to WS2 pay-core (shared notes `ws4-secret-store-integration-for-pay-core.md`): vendor engines, one boot resolver bound by `SECRET_STORE`, PSP_SECRETS as neutral `secret:` refs, `resolveForVerification` for webhook HMACs, `assertAll` readiness gate, `channel-config/secret-ref.ts` re-exports `secretStore`. WS4 does not edit pay code. Awaiting WS2 answer.
- 3 Dec, step 3 (G15 IaC), commit f7ec71c: `infra/tofu/modules/payment_secrets/{aws,huawei}` (dedicated KMS key with rotation, one container per PSP purpose, read-only policy, optional CSMS events to SMN), names identical to the engine's, `tofu validate` OK for both modules and both examples (huaweicloud 1.101.0 schema checked). Never applied, not wired into `modules/stack`. Engines 0.11.1: `__UNSET__` container value = NOT_FOUND. UNVERIFIED: Huawei Egypt region, CSMS endpoint host, IAM action names, CSMS event type names (founder).
- 3 Dec, steps 4-5 (mandate 38, G17): observability as code `platform/observability/payments` (24 metrics with bounded labels, 19 alerts covering all 11 mandate-38 classes, 4 dashboards; generated Prometheus rules, Grafana JSON, METRICS.md; not deployed; emitters are WS2). Test `platform/test/pay-observability.test.ts` 6/6 (metrics defined, labels declared and privacy-safe, every class covered, runbook anchors resolve, generated files current). Docs: `PAY_SECURITY_ARCHITECTURE.md`, `PAY_THREAT_MODEL.md` (STRIDE, 25 threats, top 6 to close before live cards), `PAY_PCI_READINESS.md` (scope, redirect data flow, acquirer/QSA questions; SAQ not assumed: merchant-of-record vs service-provider decides SAQ A vs SAQ D-SP/ROC; A-EP if embedded fields), `PAY_INCIDENT_RUNBOOK.md`, `PAY_SECRET_ROTATION_RUNBOOK.md`, `PAY_DR_RUNBOOK.md`.
- 3 Dec, step 6 (scenario J): `platform/test/pay-cloud-portability.test.ts` (J1 no AWS SDK/endpoint/signing/ARN/pinned ref in 75 provider-execution files; J2 16 neutral PSP references with containers on both clouds; J3 one configuration resolves through AWS, Huawei and local with wire-level fakes; J4 identical IaC interface and host secret contract on both clouds; J5 ratchet of open couplings). Result PARTIAL: J-OPEN-1 platform resolver treats bare refs as AWS, J-OPEN-2 pay reads secrets from process.env without a resolver, J-OPEN-3 'staging' env segment vs test/pilot/prod, J-OPEN-4 PAY_LINK_SECRET outside the catalogue; all WS2, sent to pay-core. Evidence `_docs/payments/PAY_SCENARIO_J_EVIDENCE.md`.
- 3 Dec, WS2 accepted the secretStore integration (steps 1-6 after its core push; step 7 only if channel-config is free). WS2 reports J-OPEN-3 and J-OPEN-4 closed on branch pay/ws2; WS4 removes them from the ratchet when that lands on main. WS4 added container `pay-link-secret` to `payment_secrets` (validate OK) and scenario J now asserts that per-account `ProviderAccount.secretRefs` (`/kiorex/<env>/<name>`) are neutral like `secret:` refs.
- 3 Dec, scenario J rerun by WS4 against kiorex-platform f6358d36 (clean checkout): J1-J5 pass; open J-OPEN-1, J-OPEN-2 (WS2, engines 0.11.1). Evidence refreshed.
- 3 Dec, scenario J final: WS2 adopted secretStore (kiorex-platform 47203bba strict reference rule, 9facb911 pilot/prod refuse real mode without a bound store). WS4 pushed J6 (workspace d374779) and reran in a clean checkout of a399a9ac: J1-J6 PASS, no open coupling. Residual closed by WS2 in 0a074a4c (unset SECRET_ENVIRONMENT with NODE_ENV=production counts as production-class, verified by WS4); channel-config keeps its own resolver class (comms owners, ADR-100 D1).
- WS4 founder actions: (1) verify the Huawei Cloud Egypt region and that DEW/CSMS/KMS are offered there; (2) take the CSMS endpoint host from Huawei's Regions and Endpoints page; (3) confirm the CSMS IAM action names and event type names (module variables `csms_read_actions`, `csms_event_types`); (4) decide the merchant model per country with counsel and get the SAQ or ROC requirement from the acquirer in writing; (5) collect provider AOCs; (6) approve RPO 15 min and RTO 4 h for payments; (7) assign named owners to the alert roles; (8) apply `payment_secrets` (paid, human) and put values per `PAY_SECRET_ROTATION_RUNBOOK.md`; (9) ASV contract if the SAQ requires scans.
- WS4 follow-ups: CI schedule for gitleaks/semgrep/dependency scans on pay paths; checkout-page script integrity check (PCI gap 3); wire `payment_secrets` into `modules/stack` after review.

### WS5
### WS6
### WS7
