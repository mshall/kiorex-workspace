# Kiorly Pay financial integrity model

Mandate section 42 item 27, sections 9, 15, 19 and 33. Part of the set indexed in [`README.md`](README.md). Every invariant below names the code that enforces it and the test that shows it. Labels are as of 3 December 2026.

## 1. Invariants

| # | Invariant | Enforced by | Evidence | Label |
|---|---|---|---|---|
| I1 | Every ledger transaction balances **per currency** | Deferred DB trigger (`ledger_entry_balanced`, per currency since migration `20270506091500_pay_ledger_append_only`) | `test/pay-ledger-immutable.int.spec.ts` | VERIFIED_IMPLEMENTED (private DB) |
| I2 | The ledger is append-only. UPDATE and DELETE are refused (`LEDGER_APPEND_ONLY`), and corrections are reversals (`reverseLedgerTx`) | DB triggers; the only exception is the demo purge of `demo:%` rows inside a flagged transaction | same | VERIFIED_IMPLEMENTED |
| I3 | Posting is idempotent: one ledger transaction per business event key | unique ledger key (`postLedgerTx` key) | `ledger.unit.spec.ts`, `pay.int.spec.ts` | VERIFIED_IMPLEMENTED |
| I4 | Money is integer minor units with the ISO 4217 exponent (0, 2, 3 or 4). No floating point | pay-contract `money.ts` (BigInt rounding, largest-remainder allocation); platform `policy.calc.ts` `minorExponent`; finance documents refuse non-integers | pay-contract tests; `finance-documents.unit.spec.ts` | VERIFIED_IMPLEMENTED |
| I5 | Deterministic rounding and fee allocation | pay-contract `money.ts` allocation; half-up integer VAT in finance documents | unit tests | VERIFIED_IMPLEMENTED |
| I6 | Cumulative refunds never exceed the captured amount | `PayService.refund` (`refundedMinor` cap), product API `REFUND_EXCEEDS_CAPTURE` | `pay.int.spec.ts`, scenario H | VERIFIED_IMPLEMENTED |
| I7 | A refund, capture, void or inquiry goes only to the original provider account | Orchestrator (never routed) | scenarios C, F | FIXTURE_TESTED |
| I8 | No second provider after a possible charge | `failure-class.ts`: only breaker-open, rate-limited and 400/401 fail over. Timeouts, resets, 5xx and unreadable 2xx are UNKNOWN | `failure-class.unit.spec.ts`, scenario F | FIXTURE_TESTED |
| I9 | The attempt is persisted before the provider call. The call runs outside any DB transaction | Orchestrator | scenario F | FIXTURE_TESTED |
| I10 | Attempt history is immutable: provider, account, adapter version, merchant, config version and routing decision are fixed; attempts are never deleted; final states are never reopened | DB trigger (migration `20270506093000_pay_canonical_model`) | scenarios A to I | VERIFIED_IMPLEMENTED (schema) |
| I11 | A webhook is acknowledged only after durable storage, is deduplicated per (psp, eventId), retried, dead-lettered, and replayed only with a written reason | `PayWebhookInbox`, `pay-webhook-inbox.service.ts` (flag `KX_PAY_WEBHOOK_INBOX`) | `test/pay-webhook-inbox.int.spec.ts` (8) | FIXTURE_TESTED |
| I12 | Operation-level idempotency: an `Idempotency-Key` is required on every product POST, and reusing a key for a different body is 409 | product API | scenarios | FIXTURE_TESTED |
| I13 | A merchant-initiated saved-method charge needs recorded consent | DB CHECK on `PaymentMethodToken` | saved-method suite | VERIFIED_IMPLEMENTED (schema), SIMULATED (charge) |
| I14 | A payout is approved by someone other than its requester. SUBMITTED is not receipt; CONFIRMED needs the rail; RECONCILED needs a statement match | `pay-payouts.service.ts`, `PAYOUT_MACHINE` | `test/pay-payouts-disputes.int.spec.ts` | SIMULATED |
| I15 | A payout that fails before money left releases its netted commission exactly once. A RETURNED payout keeps it | WS2 `9b258c6a` | integration test | FIXTURE_TESTED |
| I16 | Commission reconciliation: collected + deducted + invoiced = run claims; paid ≤ invoiced | `commission-collect.ts` `reconcileRun` | `commission-collect.unit.spec.ts` | VERIFIED_IMPLEMENTED |
| I17 | A sandbox payment is never reconciled against a live report | `PaymentIntent.pspMode` | `pay.int.spec.ts` | VERIFIED_IMPLEMENTED |
| I18 | Tenant isolation: a product reads and changes only its own organisation's payments, and a partner only its own invoices | product API `MERCHANT_SCOPE`; finance documents scope | scenario E, finance-documents tests | FIXTURE_TESTED |
| I19 | A kill switch is lifted only by a second person | DB CHECK on `PayKillSwitch` | scenario G | VERIFIED_IMPLEMENTED (schema) |
| I20 | An invoice shows the configuration in force when it was issued | `FinanceDocumentsService.issuerAt` (`inForce(at)`) | `finance-documents.unit.spec.ts` | FIXTURE_TESTED |

## 2. Books (one per operating model)

```mermaid
flowchart LR
  subgraph MARKETPLACE
    H[HELD patient deposits] --> PY[PROVIDER_PAYABLE]
    H --> CM[COMMISSION revenue]
    H --> RF[REFUNDS]
    FEE[PSP_FEES] --> H
  end
  subgraph STANDALONE["STANDALONE:merchant:*"]
    SR[merchant's own record, never paid out by Kiorex, no commission]
  end
  subgraph SAAS["SAAS:tenant:*"]
    SUB[Kiorly subscription revenue]
  end
```

Product ledgers (Clinic billing, Lab and Radiology append-only ledgers, Dental) record business events. The Kiorly Pay ledger records money movement. Both are keyed by the PaymentIntent id, so neither books the other's entry.

## 3. Unknown outcomes

```mermaid
flowchart LR
  T[Timeout, reset, 5xx, unreadable 2xx] --> U[Attempt and intent UNKNOWN]
  U --> Q[Status inquiry on the same account]
  U --> W[Verified webhook through the inbox]
  U --> R[Reconciliation after 24 h]
  Q --> F{Final state known?}
  W --> F
  R --> F
  F -->|yes| S[Apply via the state machine, post ledger once]
  F -->|no after the window| E[Financial exception: ops review queue]
```

Measured under load (SIMULATED, in-process, `PAY_LOAD_RESULTS_2026-12-03.md`): 0 errors, 0 duplicate attempts, ledger balanced at baseline, growth and stress.

## 4. What is not yet proven

- Real provider behaviour: idempotency keys, webhook ordering, refund semantics. Nothing is SANDBOX_VERIFIED.
- Settlement file layouts and bank statement formats (BLOCKED_EXTERNAL, LG-INT-PAY-10, LG-INT-PAY-14).
- The ledger treatment of sponsored and corporate parts needs a finance decision (LG-INT-PAY-11).
- Split settlement (G23) waits on counsel.
