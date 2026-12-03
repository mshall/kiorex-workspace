# Kiorly Pay evidence matrix (Phase 0, WS2), 3 December 2026

This is the repository-level evidence matrix from mandate section 5. WS2 checked every audit finding (`PAYMENTS_AUDIT_2026-12-03.md`) again against the tips below and kept or corrected its label. Labels follow mandate section 5: VERIFIED_IMPLEMENTED, PARTIALLY_IMPLEMENTED, FIXTURE_TESTED, SIMULATED, SANDBOX_VERIFIED, PRODUCTION_VERIFIED, BLOCKED_EXTERNAL, NOT_IMPLEMENTED, UNSUPPORTED. **No payment provider has been called from any environment, so nothing is SANDBOX_VERIFIED or PRODUCTION_VERIFIED.**

## Tips inspected

| Repo | origin/main | pay-contract pin |
|---|---|---|
| kiorex-platform | `995324c3` (last pay change `01e5f3c4`) | `vendor/kiorex-pay-contract-0.1.0.tgz` |
| clinics-management (Clinic, Nurse) | `6bdf5e1e` | 0.1.0 |
| kiorly-pharmacy | `c7c17df` | 0.2.0 |
| kiorly-lab | `13823ed` | 0.2.0 |
| kiorly-radiology (Radiology, Dental) | `a407f75` | none |
| kiorex-pay-contract | `243b3d1` (0.2.0; WS1 is moving it to 1.0.0) | n/a |
| kiorly staff app | `a8e0b64` | none |

## A. Orchestration core (kiorex-platform `apps/api/src/pay`)

Paths are relative to `kiorex-platform/apps/api/`.

| Capability | Paths and symbols | Tests | Label | Note on revalidation |
|---|---|---|---|---|
| Provider adapter contract (platform-local) | `src/pay/psp-types.ts` `PspAdapter`, `PspCapabilities`, `PspCheckoutInput` | `src/pay/psp-vendors.unit.spec.ts` (22) | VERIFIED_IMPLEMENTED | Still one of four interfaces (G1). It mixes acceptance, refund, capture, void and status in one interface; mandate section 8 asks for capability ports (WS1). |
| Adapter factory, fake, blocked, unconfigured, breaker wrapper | `src/pay/psp.ts` `pspAdapter`, `FakePspAdapter`, `RealModeBlockedPspAdapter`, `UnconfiguredPspAdapter`, `GuardedPspAdapter` | `mode-guard.unit.spec.ts` (7), `test/pay.int.spec.ts` (10) | VERIFIED_IMPLEMENTED | The factory picks by a global env mode (`PSP_MODE`, `PAYMENT_PROVIDER=vendor`), not per provider account. There is no provider registry. |
| Paymob, Fawry, Stripe, card gateway, Kiorex Pay HTTP adapters | `src/pay/psp.vendors.ts`; wire code `src/common/providers/vendors/paymob.ts`, `fawry.ts`, `stripe.ts` | `psp-vendors.unit.spec.ts`, `test/pay-real-psp.int.spec.ts` (15), `test/pay-stripe.int.spec.ts` | FIXTURE_TESTED | The Paymob wire code is still a platform-own copy (G2). WS1 is adopting these files into pay-contract `/psp-vendors`. |
| InstaPay and neutral HTTP PSP | `src/pay/psp-http.ts` `HttpPspAdapter`, `src/common/providers/payment.mapping.ts` | `pay-real-psp.int.spec.ts` | FIXTURE_TESTED | |
| Bank IPN rail | `src/pay/psp-bank-ipn.ts`, `PayUnifiedService.ingestIpnFile` | `test/pay-unified.int.spec.ts` (10) | FIXTURE_TESTED; bank layout BLOCKED_EXTERNAL (LG-INT-PAY-14) | |
| Layered PSP config (code, env, `*` row, market row) | `src/pay/psp-config.ts` `resolveSettings`, `src/pay/psp-config.service.ts` `choose`, `candidates`; Prisma `PspSetting` (version int) | `pay-ready.unit.spec.ts` (19) | PARTIALLY_IMPLEMENTED | It has a version number but no history, diff, dry run, rollback, effective dates or approval. Precedence covers only market. Mandate section 12 is NOT_IMPLEMENTED beyond this. |
| Secrets by reference | `psp-config.ts` `PSP_SECRETS`, `SECRET_REF_PATTERN` | `pay-ready.unit.spec.ts` | VERIFIED_IMPLEMENTED (AWS paths); Huawei is WS4 (G15) | |
| Real-mode maker-checker | `src/common/providers/mode-guard.ts` `assertRealModeApproved`, `realModeDecision` | `mode-guard.unit.spec.ts` | VERIFIED_IMPLEMENTED | Fails closed. The approval is per provider key, not per provider account or market. |
| Circuit breaker, call recorder | `src/pay/psp-breaker.ts`, `psp-recorder.ts` | `test/pay-edge.int.spec.ts` (5) | VERIFIED_IMPLEMENTED | |
| Failover on deposit checkout | `PayService.createDepositIntent` (fails over only on `PspCircuitOpenError`) | `pay-edge.int.spec.ts` | PARTIALLY_IMPLEMENTED | Safe: it moves on only when the breaker refused the call before anything was sent. But the attempt is never persisted: the provider call runs inside the DB transaction, so a timeout rolls back and leaves no record of a checkout session that may exist at the provider. There is no failure classification (mandate section 15). |
| Routing | `PayUnifiedService` route ordering (line ~155) over pay-contract `orderProviders`, `PayOrgProviderPref`, policy `PAY_ROUTING_POLICY` | `pay-unified.unit.spec.ts` (7), `pay-unified.int.spec.ts` | PARTIALLY_IMPLEMENTED | Market, organisation preference and success rate are covered. Missing: hard-constraint layer, versioned and persisted decisions, simulation, shadow, canary. The deposit checkout does not use it (G10, confirmed: `createDepositIntent` calls `PspConfigService.candidates`). |
| Payment intent | Prisma `PaymentIntent` (status `CREATED, AUTHORIZED, CAPTURED, FAILED, VOIDED, REFUNDED, PARTIALLY_REFUNDED`) | `pay.int.spec.ts` | PARTIALLY_IMPLEMENTED | Holds `psp` and `pspRef` only. No attempt entity, provider account, adapter version, config version, routing decision, or PENDING / UNKNOWN state. |
| Webhook receipt and dedupe | `PayService.handlePspWebhook`, `ingestVerifiedEvent`, `applyPollEvent`; Prisma `WebhookReceipt` | `pay.int.spec.ts`, `pay-real-psp.int.spec.ts` | PARTIALLY_IMPLEMENTED | Signature check and dedupe exist, and state changes are guarded (for example `updateMany where status`), which tolerates most out-of-order events. But processing runs in the request path; on failure the receipt is **deleted** (no durable failure record, no DLQ, no authorised replay); the raw body is not kept; unknown event types are dropped. |
| Status polling fallback | `PayService.pollPending`, `pollOne` | `pay-ready.unit.spec.ts` | VERIFIED_IMPLEMENTED | |
| Ledger: double entry, balanced at commit | `src/pay/ledger.ts`, `pay-ledger.ts` `postLedgerTx`; migration `20261119135817_init` lines 735-744 (`ledger_entry_balanced`) | `ledger.unit.spec.ts` (10), `pay.int.spec.ts` | VERIFIED_IMPLEMENTED | |
| Ledger: append-only at the database (G16) | none | `pay.int.spec.ts` line 146 even deletes ledger rows to simulate tampering | NOT_IMPLEMENTED (confirmed) | `prisma/demo/seed-demo.ts` line 61 deletes `demo:%` ledger rows; that needs a controlled path. |
| Ledger currency | `LedgerEntry.currency` default EGP | none | PARTIALLY_IMPLEMENTED | Balance is checked across currencies, not per currency. |
| Refunds | Prisma `Refund` (`idempotencyKey` unique), `PayService.refund`, `settleRefund`, `retryRefund`, `refund-allocation.ts` | `pay.int.spec.ts`, `pay-ready.unit.spec.ts` | VERIFIED_IMPLEMENTED | Refunds stay with the original PSP (`p.psp`); cumulative refunds are capped by `refundedMinor`. |
| Capture and void (manual) | `PayService.captureAuthorized`, `voidAuthorized` | `pay-ready.unit.spec.ts` | VERIFIED_IMPLEMENTED; capture at booking confirmation NOT_IMPLEMENTED (G9 confirmed) | |
| Disputes | Prisma `PaymentDispute`, `PayService.recordDispute`, `applyChargebackLoss` | `pay-ready.unit.spec.ts` | PARTIALLY_IMPLEMENTED | No evidence deadlines workflow or manual intake API. Paymob and Fawry notices are BLOCKED_EXTERNAL (LG-INT-PAY-6, G8). |
| Settlement import and reconciliation | `settlement-import.ts`, `pay-reconcile.service.ts`, `PspSettlementFile`, `PspSettlementLine`, `ReconciliationRun` | `pay.int.spec.ts` | VERIFIED_IMPLEMENTED; real layouts BLOCKED_EXTERNAL | |
| Payouts | Prisma `Payout` (`SENT`, `KIORLY_RECORDED`), `PayService.runPayouts` | `pay.int.spec.ts` | PARTIALLY_IMPLEMENTED (record only) | G3 confirmed: no requested, approved, submitted, confirmed, returned states; no rail; SENT is written with no evidence of receipt. |
| Pay links, QR plan | `PayLinkIssue`, pay-contract `links.ts`, `qrPlan` | `pay-unified.int.spec.ts` | VERIFIED_IMPLEMENTED | |
| Fraud shadow scorer | `PayFraudAssessment`, pay-contract `fraud.ts` | `pay-unified.unit.spec.ts` | VERIFIED_IMPLEMENTED (shadow only) | |
| Provider registry, capability registry, provider account, merchant account, legal entity | none | none | NOT_IMPLEMENTED | Mandate sections 10, 11, 17. |
| Provider lifecycle (DRAINING, RETIRED) | only `enabled` in `PspSettings` | none | NOT_IMPLEMENTED | |
| Country profile for payments | `src/market/market-registry.ts` (EG, SA, AE, currency, time zone) | `test/kiorly-markets.int.spec.ts`, `market-immutable.int.spec.ts` | PARTIALLY_IMPLEMENTED | No payment fields (methods, settlement currency, refund policy, legal entities). |
| Unified product payment API | only `POST /pay/links` with `ProductKeyGuard` (`pay.controller.ts` line 52) | `pay.int.spec.ts` | NOT_IMPLEMENTED | Shape agreed with WS1 on 3 Dec: `/api/v1/kiorly-pay/v1`, signed with the product-key HMAC (`signControlPlaneRequest`). |
| Saved methods and recurring (orchestration side) | `CommissionSavedMethod`; commission collection fails closed (LG-COM-4) | `commission-collect.unit.spec.ts` | PARTIALLY_IMPLEMENTED; real charge NOT_IMPLEMENTED (G4) | |
| Operating models A, B, C kept apart in accounting | the Pay ledger is marketplace (B) only; Clinic and products keep their own ledgers (`ledger.ts` header, KX-09 section 06) | none | PARTIALLY_IMPLEMENTED | Not modelled as an explicit attribute on payments. |
| Metrics and alerts | none specific to payments | none | NOT_IMPLEMENTED | |
| Load test | none | none | NOT_IMPLEMENTED | |

## B. Commissions (`apps/api/src/commissions`)

| Capability | Paths | Tests | Label |
|---|---|---|---|
| Claims, policies, rates, overrides with maker-checker | `commission-policy*.ts`, `commission-rate*.ts`, Prisma `CommissionClaim`, `CommissionPolicy`, `CommissionRatePolicy`, `CommissionOrgRateLink` | `test/commission*.int.spec.ts` (8 suites), unit specs | VERIFIED_IMPLEMENTED |
| Collection modes, dunning, runs | `commission-collect*.ts`, `CommissionRun`, `CommissionAttempt` | `commission-collect.unit.spec.ts` | VERIFIED_IMPLEMENTED; saved-method real charge NOT_IMPLEMENTED |
| Tender netting, statements, bilingual PDF | `commission-tender.ts`, `commission-partner-statement.*`, `bilingual-pdf.ts` | unit and integration | VERIFIED_IMPLEMENTED |
| Split settlement | none | none | NOT_IMPLEMENTED; BLOCKED_EXTERNAL on counsel (G23, LG-INT-PAY-19) |

## C. Products (outside WS2; recorded so WS5 has one baseline)

| Product | Paths | Label |
|---|---|---|
| Clinic `PaymentGateway` with its own Paymob code | `clinics-management/apps/api/src/billing-platform/payment-gateways/paymob.gateway.ts`, `payment-gateway.interface.ts`, `pay-contract-bridge.ts` | FIXTURE_TESTED; duplicate (G1, G2) |
| Pharmacy, Lab `PaymentProvider` (re-exports pay-contract vendors) | `providers/payment-provider.ts`, `providers/vendors/*` | FIXTURE_TESTED |
| Pharmacy, Lab `BillingChargePort` real mode | `subscription/billing.port.ts` (throws `LG-SUB-5`) | NOT_IMPLEMENTED by design |
| Radiology, Dental online payment | none (local append-only ledgers only) | NOT_IMPLEMENTED (G5) |
| Version drift | 0.1.0 (platform, Clinic) vs 0.2.0 (Pharmacy, Lab) vs none (Radiology) | confirmed (G7) |

## D. Gap revalidation G1-G23

| Gap | Revalidated status at the tips above | Label |
|---|---|---|
| G1 four adapter interfaces | Confirmed: `PspAdapter`, Clinic `PaymentGateway`, product `PaymentProvider`, `BillingChargePort` | open |
| G2 three Paymob copies | Confirmed: platform `common/providers/vendors/paymob.ts`, Clinic `paymob.gateway.ts`, pay-contract `psp-vendors/paymob.ts` | open |
| G3 payout ports | Confirmed: `Payout` is a record | NOT_IMPLEMENTED |
| G4 saved-card charging | Confirmed: fails closed | NOT_IMPLEMENTED |
| G5 Radiology, Dental | Confirmed | NOT_IMPLEMENTED |
| G6 Egypt ETA | Confirmed (WS3) | NOT_IMPLEMENTED |
| G7 version drift | Confirmed | open |
| G8 dispute notices | Model exists; Paymob and Fawry formats unknown | BLOCKED_EXTERNAL |
| G9 capture at confirmation | Confirmed | NOT_IMPLEMENTED |
| G10 deposit routing | Confirmed | NOT_IMPLEMENTED |
| G11 terminal | Confirmed (WS1) | NOT_IMPLEMENTED |
| G12 Apple Pay, Google Pay | No integration id configured anywhere | NOT_IMPLEMENTED |
| G13 vendor QR | Link QR only | NOT_IMPLEMENTED |
| G14 sandbox contract tests | Fixtures only, no CI job | NOT_IMPLEMENTED |
| G15 Huawei secrets | WS4 | NOT_IMPLEMENTED |
| G16 ledger immutability | Confirmed; the mandate raises it to P0 | NOT_IMPLEMENTED |
| G17 PCI evidence | WS4 | NOT_IMPLEMENTED |
| G18, G19 Gulf rails | Market profiles SA and AE exist with no payment rails | NOT_IMPLEMENTED |
| G20 ZATCA, UAE | WS3 | NOT_IMPLEMENTED |
| G21 BNPL | none | NOT_IMPLEMENTED |
| G22 Arabic documents | Commission statements are bilingual (`bilingual-pdf.ts`); payment receipts are not | PARTIALLY_IMPLEMENTED |
| G23 split settlement | Counsel | BLOCKED_EXTERNAL |

## E. New findings not in the audit

1. **Webhook failure deletes the dedupe record** (`PayService.handlePspWebhook`, `ingestVerifiedEvent`, `applyPollEvent`). This keeps a retry possible, but it also leaves no record that the event arrived or failed. The raw body is lost, and an event that fails every time disappears silently once the PSP stops retrying. P0, fixed in WS2 step 2.
2. **The provider call runs inside the database transaction** (`createDepositIntent`). A slow provider holds a DB connection and a row lock for up to 20 s, and a timeout leaves no attempt record. P0 for the attempt model (step 3).
3. **Ledger balance is not checked per currency.** A transaction with debit 100 EGP and credit 100 SAR passes the trigger. P0, fixed with the append-only migration.
4. **A test and the demo seed delete ledger rows** (`test/pay.int.spec.ts` line 146, `prisma/demo/seed-demo.ts` line 61). Both need a controlled path once the ledger is append-only.

## F. Prioritised WS2 plan

Same order as the WS2 brief: (1) this matrix; (2) P0 safety: append-only ledger with per-currency balance, durable webhook inbox with DLQ and authorised replay, failure classification, operation-level idempotency; (3) canonical attempt, provider account, merchant account, legal entity, state machines; (4) registries, control plane, lifecycle, country profiles; (5) routing with decisions, wired into deposits (G10) and capture at confirmation (G9); (6) payouts, saved methods, disputes, operating models; (7) product API; (8) consume WS1 `/psp-vendors`; (9) second Egypt adapter from public docs; (10) scenarios A-I, load test, metrics and alerts.

## G. WS2 delivery, 3 December 2026 (kiorex-platform branch pay/ws2, pushed to main)

| Capability | Paths | Tests | Label now |
|---|---|---|---|
| Ledger append-only, reversals, balance per currency (G16) | migration `20270506091500_pay_ledger_append_only`; `pay/pay-ledger.ts` `reverseLedgerTx` | `test/pay-ledger-immutable.int.spec.ts` (5) | VERIFIED_IMPLEMENTED (private database) |
| Durable webhook inbox, dedupe, out-of-order retry, DLQ, authorised replay | `pay/pay-webhook-inbox.service.ts`, `PayWebhookInbox`; flag `KX_PAY_WEBHOOK_INBOX` | `test/pay-webhook-inbox.int.spec.ts` (8) | FIXTURE_TESTED |
| Failure classes, no failover after an unknown outcome | `pay/failure-class.ts`, `orchestration/pay-orchestrator.service.ts` | `failure-class.unit.spec.ts`, scenario F | FIXTURE_TESTED |
| Canonical attempts with fixed history, routing decisions, kill switches, method tokens, payout and dispute fields | migration `20270506093000_pay_canonical_model` | scenarios A-I | VERIFIED_IMPLEMENTED (schema), FIXTURE_TESTED (behaviour) |
| Provider registry, capability layers, merchants, legal entities, country profiles, lifecycle, overrides with locks | `orchestration/types.ts`, `control-plane.ts`; growth-config kind `PAY_CONTROL_PLANE` | `orchestration.unit.spec.ts`, scenarios | FIXTURE_TESTED |
| Control plane: maker-checker, versions, diff, rollback, dry run, last-known-good, kill switches | `orchestration/pay-control-plane.service.ts`, `.controller.ts` | scenario G | FIXTURE_TESTED |
| Routing engine (hard constraints, 5 strategies, canary, shadow, override, explainable decisions) | `orchestration/routing.ts` | `orchestration.unit.spec.ts` | FIXTURE_TESTED |
| Product payment API | `orchestration/pay-product-api.controller.ts`; flag `KX_PAY_ORCHESTRATION` | scenarios | FIXTURE_TESTED |
| G9, G10 | `PayService.captureOnConfirmation`, deposit router; flags `KX_PAY_CAPTURE_ON_CONFIRM`, `KX_PAY_DEPOSIT_ROUTING` | `test/pay-g9-g10.int.spec.ts` (2) | FIXTURE_TESTED |
| Payout lifecycle and payout-file rail (G3) | `pay/pay-payouts.service.ts`; flag `KX_PAY_PAYOUT_LIFECYCLE` | `test/pay-payouts-disputes.int.spec.ts` (3) | SIMULATED |
| Dispute intake (G8) | `PayPayoutService` dispute methods, `recordDispute(source)` | same | PARTIALLY_IMPLEMENTED; vendor notices BLOCKED_EXTERNAL |
| One home for vendor wire code (G2, platform side) | `common/providers/vendors/{paymob,fawry,stripe,card-fingerprint,psp-event}.ts` re-export pay-contract 1.0.0 | PSP vendor unit specs, `pay-real-psp`, `pay-stripe` | VERIFIED_IMPLEMENTED |
| Kashier adapter (second Egypt provider) | `orchestration/adapters/kashier.ts` | `kashier.unit.spec.ts` (5, incl. the documentation's test vector) | FIXTURE_TESTED; sandbox BLOCKED_EXTERNAL |
| Payment metrics and alert rules | `pay/pay-metrics.service.ts`; `_docs/payments/PAY_METRICS_AND_ALERTS.md` | `test/pay-load.int.spec.ts` (metrics case) | BUILT, FIXTURE_TESTED |
| Synthetic load (baseline, growth, stress) | `test/pay-load.int.spec.ts` (opt-in `PAY_LOAD=1`) | measured results in `_docs/payments/PAY_LOAD_RESULTS_2026-12-03.md` | SIMULATED (in-process) |
| Scenario J couplings J-OPEN-3, J-OPEN-4 | `pay/psp-config.ts` `secretEnvSegment`, `PAY_LINK_SECRET` in `PSP_SECRETS` | `pay-real-psp` | closed; J-OPEN-1, J-OPEN-2 (secret store adoption) open |
