# Kiorly Pay migration strategy

Mandate section 42 item 31 and section 41. Part of the set indexed in [`README.md`](README.md). The migration is owned by WS5 (products) and WS2 (core). This document holds the rules and the order. Progress is recorded in [`PAY_PROGRAMME_TRACKER.md`](PAY_PROGRAMME_TRACKER.md).

**State on 4 December 2026.** The code for steps S1 to S5 below is built in every product behind flags that default to off, and the joint runs against the real platform API passed with the synthetic provider (SIMULATED). No flag has been turned on for a real organisation, so no data has been cut over and S6 (removing legacy gateways) has not started. Carried references: Clinic `ClinicPayLink.kiorlyPayIntentId` (additive), Pharmacy `PayLink.route` and `gatewayLinkId`.

## 1. Inventory (what moves)

| Product | From | To | Data to carry | Owner |
|---|---|---|---|---|
| Kiorex marketplace deposits | `PayService` legacy path, per-PSP settings (`psp-config.ts`) | Orchestrator with control-plane provider accounts (G10 first, flag `KX_PAY_DEPOSIT_ROUTING`) | Open intents, refunds, disputes, payouts; `psp` and `pspRef` stay on the intent | WS2 |
| Clinic, Nurse | `billing-platform/payment-gateways/*` (own Paymob copy), `pay-contract-bridge.ts` 0.1.0 | Product API client (`@kiorex/pay-contract/client`) | Gateway references on invoices and collections; tokens from `tokenize` (provider-bound) | WS5 |
| Pharmacy, Lab | `providers/payment-provider.ts` (pay-contract 0.2.0 vendors) | Product API client | Pay-link references, customer credit, payer claims | WS5 |
| Subscriptions (Clinic E33, Pharmacy and Lab ports) | `BillingChargePort` (fails closed, LG-SUB-5) | Saved-method charges on the product API | Mandates and consent records | WS5 |
| Radiology, Dental | Local ledgers only | Product API for online payment (G5); local ledgers stay as business records | none to migrate (new capability) | WS5 |
| Commission saved-method collection | `CommissionSavedMethod` | `PaymentMethodToken` link (already added) | Consent | WS2 |

## 2. Rules

1. **One owner per record.** The product owns the business event (an invoice paid) and Kiorly Pay owns the money movement. Ownership never moves twice.
2. **No dual execution.** No real operation runs on both the old and the new path. Shadow processing never creates an external transaction (routing shadow decisions are recorded, never sent).
3. **Preserve references.** Provider references, payment ids, refund ids and settlement references keep their original values. New canonical attempts point to them, and history is never reassigned.
4. **Tokens are not portable** across providers. A token moves only with its own provider account. Switching providers means controlled re-enrolment with consent.
5. **Pending and unknown items finish where they started.** An open intent, refund, dispute or payout on the old path is completed on the old path, or adopted read-only by the core for inquiry. It is never re-sent.
6. **Feature flags per product and market**, all defaulting to off. Turn on with a canary organisation first. Rollback is the flag, and no data is rewritten.
7. **Legacy code is removed only after verification:** the flag has been on for the agreed period, reconciliation is clean, and no open items remain on the old path. Legacy data is kept until retention, reconciliation and audit no longer need it.
8. **Version alignment:** every consumer pins `@kiorex/pay-contract` ^1 and runs the compatibility check (`kiorly-pay-compat`). The breaking `paymentId` change in 1.0.0 (an unsigned Paymob field is no longer trusted) must be absorbed before upgrade (WS1 hand-over).

## 3. Order

```mermaid
flowchart LR
  S0[Core ready behind flags<br/>WS2, done 3 Dec] --> S1[Kiorex deposits via unified routing<br/>G10 flag, canary]
  S1 --> S2[Clinic onto the product API<br/>canary clinic, both branches]
  S2 --> S3[Pharmacy and Lab onto the product API]
  S3 --> S4[Subscriptions charge via saved methods<br/>after a verified provider token API]
  S4 --> S5[Radiology and Dental online payments, G5]
  S5 --> S6[Remove the legacy gateways<br/>after the verification window]
```

Each step needs:
- its integration and E2E suites green;
- clean reconciliation for the canary;
- a written rollback.

The Clinic is deployed (pilot). Its changes go to both the `kiorex` and `main` branches, and `main` only with `[skip ci]` until a deploy is authorised.

## 4. Verification per step

- **Counts:** intents, attempts, refunds and payouts per day are equal between the old records and the core's read model.
- **Amounts:** ledger balances per currency equal the provider settlement lines (reconciliation run CLEAN).
- **No duplicates:** zero intents with two captured attempts (the duplicate-charge indicator alert in `PAY_METRICS_AND_ALERTS.md`).
- **Rollback rehearsal:** turn the flag off on the canary and confirm the old path still serves its open items.
