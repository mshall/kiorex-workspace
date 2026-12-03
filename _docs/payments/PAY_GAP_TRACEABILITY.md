# Kiorly Pay gap traceability matrix (G1 to G23)

Mandate section 42 item 35, and section 39. Part of the set indexed in [`README.md`](README.md). This matrix traces each gap from the audit, through the mandate section that asks for it, to the code, tests, owner, remaining work and external dependency. **The status column is a snapshot of 4 December 2026, refreshed after WS5 and WS6 landed (final). Live status is in the tracker's gap table ([`PAY_PROGRAMME_TRACKER.md`](PAY_PROGRAMME_TRACKER.md)), which wins if the two differ.** Dependency IDs (Dxx) refer to [`PAY_EXTERNAL_DEPENDENCIES.md`](PAY_EXTERNAL_DEPENDENCIES.md).

Externally blocked items are never marked complete. Architectural readiness is not the same as real integration or production approval.

| Gap | Audit priority | Mandate section | Owner | Code | Tests | Status (4 Dec) | Remaining | Depends on |
|---|---|---|---|---|---|---|---|---|
| G1 four adapter interfaces | P0 | 7, 8 | WS1, WS2, WS5 | pay-contract `ports.ts` (26 capability ports); platform orchestration adapters | pay-contract contract kit; platform orchestration unit tests | Done in code: every product is a product API client (Clinic `14e597a0`, Pharmacy `f298a88`, Lab `46e6b99`, Radiology/Dental `0b2a9a6`), flags off | Turn flags on per organisation after a sandbox run; then remove legacy paths (migration S6) | D02-D04, D33 |
| G2 three Paymob copies | P0 | 7 | WS1, WS2, WS5 | pay-contract `psp-vendors/paymob.ts`; platform `common/providers/vendors/*` re-export it | PSP vendor unit specs, `pay-real-psp` | Done: Clinic, Pharmacy and Lab vendor wire code removed; only pay-contract `/psp-vendors` remains | Clinic's mock-only `paymob.gateway.ts` (mock mode) goes with the legacy gateway after cutover | none |
| G3 payout ports | P0 | 22 | WS1, WS2 | `PayoutPort`; `pay/pay-payouts.service.ts`; flag `KX_PAY_PAYOUT_LIFECYCLE` | `test/pay-payouts-disputes.int.spec.ts` | SIMULATED | Real rail | D13, D17 |
| G4 saved-card charging | P0 | 21 | WS1, WS2, WS5 | `SavedMethodPort`, `TokenChargePort`; `PaymentMethodToken`; product API `saved-methods` | saved-method integration suite | SIMULATED: Clinic, Lab renewals by MIT in joint runs; Pharmacy on the fake API | Vendor token API; Pharmacy adopts client 1.3.0 `chargeSavedMethod`; re-enrolment of cards saved in the Clinic before migration | D18 |
| G5 Radiology and Dental online payments | P0 | 32 | WS5 | kiorly-radiology `0b2a9a6`, `f702c1c`, `569d407`, `d7172ec`; flags `radiology.kiorly_pay`, `dental.kiorly_pay` | `apps/api/test/kiorly-pay.e2e.test.ts` (10), `apps/dental-api/test/kiorly-pay.e2e.test.ts` (5), joint runs, xp-24 | SIMULATED | Marketplace imaging payment (FD-R05); real merchants and keys | D31, D33 |
| G6 Egypt ETA | n/a | 26 | WS3 | none, by decision; guard tests `no-tax-authority` in 5 places | guard tests | UNSUPPORTED (ADR-011, reaffirmed 3 Dec 2026) | none | D30 (optional) |
| G7 version drift | P0 | 7 | WS1 | pay-contract 1.2.0; `kiorly-pay-compat`; `npm run api:check` | pay-contract tests | Done: platform 1.2.0+, Clinic, Lab, Radiology/Dental 1.3.0, Pharmacy 1.2.0; `kiorly-pay-compat` in consumer CI | Workspace-level compat job (`compat-check.mjs --workspace`) | none |
| G8 dispute notifications | P1 | 33 | WS2 | `PayPayoutService` dispute intake; `DISPUTE_MACHINE` | `test/pay-payouts-disputes.int.spec.ts` | PARTIALLY_IMPLEMENTED | Automatic vendor notices | D10 |
| G9 capture at confirmation | P1 | 32 | WS2 | `PayService.captureOnConfirmation`; flag `KX_PAY_CAPTURE_ON_CONFIRM` | `test/pay-g9-g10.int.spec.ts` | FIXTURE_TESTED | Flag on after sandbox | D02 |
| G10 deposit checkout routing | P1 | 14, 32 | WS2 | deposit router; flag `KX_PAY_DEPOSIT_ROUTING` | `test/pay-g9-g10.int.spec.ts` | FIXTURE_TESTED | Flag on after sandbox | D02 |
| G11 terminal abstraction | P1 | 8, 24 | WS1 | `TerminalPort`; kxref | pay-contract tests | Port done; adapters BLOCKED_EXTERNAL | Vendor adapter | D19 |
| G12 Apple Pay, Google Pay | P1 Egypt, P0 Gulf | 24 | WS1, WS2 | method catalogue `wallet.apple_pay`, `wallet.google_pay`; `WalletPort`; Stripe manifest | pay-contract tests | FIXTURE_TESTED by configuration (Paymob Quick Payments ids, `bf1224ac`); enablement BLOCKED_EXTERNAL | Paymob enablement, ids, written confirmation, Apple Pay domain verification, sandbox run | D14 |
| G13 vendor QR | P1 | 24 | WS1 | `QrPort`, `qr.instapay`, `qr.meeza` | pay-contract tests | Port done; adapters BLOCKED_EXTERNAL | Vendor QR adapter | D15 |
| G14 sandbox contract testing | P0 | 36 | WS1, WS2 | `@kiorex/pay-contract/testkit` (33 checks); Kashier adapter | testkit self-tests, `kashier.unit.spec.ts` | Kit done; sandbox runs BLOCKED_EXTERNAL | Isolated sandbox CI job once references resolve | D02, D03, D04 |
| G15 Huawei secrets | P0 (Egypt prod) | 28 | WS4 | engines 0.11.1 `secretStore`; `pay/pay-secrets.ts`; `infra/tofu/modules/payment_secrets` | `platform/test/secret-store.test.ts`, `pay-cloud-portability.test.ts` | FIXTURE_TESTED; cloud facts BLOCKED_EXTERNAL | Apply IaC, verify region and endpoint | D24, D25 |
| G16 ledger immutability | P0 (mandate) | 19 | WS2 | migration `20270506091500_pay_ledger_append_only` | `test/pay-ledger-immutable.int.spec.ts` | VERIFIED_IMPLEMENTED (private DB) | none | none |
| G17 PCI evidence | P1 | 27 | WS4 | `PAY_PCI_READINESS.md` | n/a | Readiness pack written; SAQ BLOCKED_EXTERNAL | SAQ or ROC decision, AOCs | D22, D23, D27 |
| G18 Saudi and UAE acquiring extensibility | P2 | 13, 18 | WS1, WS2 | country profiles, legal entities, per-currency ledger, three-decimal money | scenario D | Ready by configuration; no Gulf adapter | Acquirer adapter with official access | D21 |
| G19 Gulf local methods | P2 | 24 | WS1 | `card.mada`, `cash_reference.sadad` in the catalogue | pay-contract tests | Catalogue ready; adapters BLOCKED_EXTERNAL | Adapters | D21 |
| G20 ZATCA and UAE e-invoicing | n/a | 26 | WS3 | none, by decision | guard tests | UNSUPPORTED (ADR-011) | none | none |
| G21 BNPL abstraction | P2 | 24 | WS1 | `BnplPort`; `bnpl.valu`, `tabby`, `tamara` | pay-contract tests | Port done; adapters BLOCKED_EXTERNAL | Adapters | D20 |
| G22 Arabic financial documents | P2 | 26 | WS3 | `kiorex-platform/apps/api/src/finance-documents`; `commissions/bilingual-pdf.ts` | `finance-documents.unit.spec.ts` (37), `test/finance-documents.int.spec.ts` (5, private Postgres) | VERIFIED_IMPLEMENTED | Copyable Arabic text (ToUnicode map, Clinic and platform copies) | none |
| G23 marketplace split settlement | depends on counsel | 20 | WS2, counsel | control plane refuses production approval of MARKETPLACE_SPLIT; separate ledger books | scenarios | BLOCKED_EXTERNAL | Counsel decision, then a provider split capability | D17 |

## Acceptance scenarios (mandate section 37)

These are traced the same way. Live results are in the tracker's acceptance table.

| Scenario | Owner | Evidence | Snapshot (4 Dec) |
|---|---|---|---|
| A add a provider | WS2 | `kiorex-platform/apps/api/test/pay-scenarios.int.spec.ts` | PASS (SIMULATED) |
| B switch providers by configuration | WS2 | `kiorex-platform/apps/api/test/pay-scenarios.int.spec.ts` | PASS (SIMULATED) |
| C disable a provider; history serviceable | WS2 | `kiorex-platform/apps/api/test/pay-scenarios.int.spec.ts` | PASS (SIMULATED) |
| D add a country by configuration | WS2 | `kiorex-platform/apps/api/test/pay-scenarios.int.spec.ts` | PASS (SIMULATED) |
| E merchant isolation | WS2 | `kiorex-platform/apps/api/test/pay-scenarios.int.spec.ts` | PASS (SIMULATED) |
| F outage and unknown outcome, no double charge | WS2 | `kiorex-platform/apps/api/test/pay-scenarios.int.spec.ts` | PASS (SIMULATED) |
| G invalid configuration rejected or rolled back | WS2 | `kiorex-platform/apps/api/test/pay-scenarios.int.spec.ts` | PASS (SIMULATED) |
| H financial integrity | WS2 | `kiorex-platform/apps/api/test/pay-scenarios.int.spec.ts` + `pay-ledger-immutable`, `pay-payouts-disputes` | PASS (SIMULATED) |
| I drain and retire | WS2 | `kiorex-platform/apps/api/test/pay-scenarios.int.spec.ts` | PASS (SIMULATED) |
| J cloud portability | WS4 | `platform/test/pay-cloud-portability.test.ts` J1 to J6, `PAY_SCENARIO_J_EVIDENCE.md` | PASS (FIXTURE_TESTED), no open coupling |

None of these is SANDBOX_VERIFIED: they run against the synthetic provider and fixtures.
