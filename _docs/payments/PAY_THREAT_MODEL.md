# Kiorly Pay: threat model (STRIDE over the payment flows)

Owner: WS4. Written 3 Dec 2026 against origin/main that day. Method: STRIDE applied to each payment flow and trust boundary in `PAY_SECURITY_ARCHITECTURE.md` (B1-B7). Review this model whenever a provider, a payment method, an operating model or a cloud changes, and at least once a year.

Rating: likelihood (L) and impact (I) from 1 to 3; risk = L x I. "Owner" is the workstream that closes the gap. Status uses the programme evidence labels.

## Flows in scope

| Id | Flow |
|---|---|
| F1 | Patient checkout: create intent, redirect to the hosted page, return |
| F2 | Provider webhook to the inbox, then state change and ledger posting |
| F3 | Status polling and unknown-outcome resolution |
| F4 | Refund, void, dispute |
| F5 | Settlement import, reconciliation |
| F6 | Commission and payout to clinics (bank payouts, counsel-gated) |
| F7 | Saved method and recurring charge (G4, fails closed today) |
| F8 | Payment configuration: provider, route, fee, mode, secret reference (control plane) |
| F9 | Secret resolution from the cloud secret store |
| F10 | Product to Kiorly Pay service calls |

## Spoofing

| # | Threat | Flow | L | I | Risk | Mitigation | Status | Owner |
|---|---|---|---|---|---|---|---|---|
| T-S1 | Forged webhook marks an unpaid booking as paid | F2 | 2 | 3 | 6 | Signature per provider, timestamp tolerance, dedupe; amount and currency compared with the intent; spikes alerted (`KiorlyPayInvalidWebhookSpike`) | BUILT (signature, dedupe); amount check to confirm in WS2 inbox | WS2 |
| T-S2 | Fake hosted page: attacker changes the checkout URL (XSS or a compromised web bundle) to a phishing page | F1 | 2 | 3 | 6 | Checkout URL comes from the API, never from the client; redirect host allow-list per provider; CSP and SRI on the Kiorex web app; script inventory on the redirecting page (PCI pack, section 4) | PARTIAL: allow-list and CSP review needed | WS2, WS5 |
| T-S3 | A product impersonates another product or organisation to create or refund payments | F10 | 2 | 3 | 6 | Signed service requests with a per-product key; org scoping in Kiorly Pay; tenant sweep tests | PARTIAL (unified product API in progress) | WS2, WS5 |
| T-S4 | Stolen staff session approves a refund or payout | F4, F6, F8 | 2 | 3 | 6 | SSO plus MFA; maker-checker; step-up for money actions; anomaly alerts | PARTIAL | WS2, WS6 |
| T-S5 | Workload credential theft lets an attacker read payment secrets | F9 | 1 | 3 | 3 | Workload identity only (no static keys); read-only policy scoped to payment secrets; KMS decrypt only via the secret service; CloudTrail or CTS audit | IaC written, not applied | WS4, founder |

## Tampering

| # | Threat | Flow | L | I | Risk | Mitigation | Status | Owner |
|---|---|---|---|---|---|---|---|---|
| T-T1 | Ledger rows edited or deleted to hide a loss | F2, F5, F6 | 1 | 3 | 3 | Append-only ledger enforced by the database; per-currency balance; hash-chained audit (E48); daily integrity check (`KiorlyPayLedgerImbalance`) | NOT_IMPLEMENTED (G16 P0) | WS2 |
| T-T2 | Amount or currency changed between intent and provider session (client tampering) | F1 | 2 | 3 | 6 | Amount is server-side from the booking or order; webhook amount is compared with the intent; a mismatch raises a financial exception | PARTIAL | WS2 |
| T-T3 | Unauthorised routing or fee change sends money to a wrong account | F8 | 1 | 3 | 3 | Maker-checker; config versioning and rollback (scenario G); `KiorlyPayUnauthorisedConfigChange` | PARTIAL | WS2 |
| T-T4 | Secret reference repointed to an attacker-controlled value, or an inline secret pasted into config | F8, F9 | 1 | 3 | 3 | References validated (`parseSecretRef`); inline values refused (`looksLikeSecretValue`); environment pinning (`WRONG_ENVIRONMENT`); secret_ref changes are maker-checker and alerted | Engine FIXTURE_TESTED; control-plane wiring WS2 | WS2, WS4 |
| T-T5 | Settlement file altered before import | F5 | 1 | 2 | 2 | Fetch from the provider over TLS, or SFTP with provider signature where offered; file hash recorded; totals reconciled against the ledger | PARTIAL | WS2 |

## Repudiation

| # | Threat | Flow | L | I | Risk | Mitigation | Status | Owner |
|---|---|---|---|---|---|---|---|---|
| T-R1 | Staff member denies approving a refund or payout | F4, F6 | 2 | 2 | 4 | Maker and checker ids in the audit chain; exports audited (`CommissionExportAudit`) | BUILT (commissions); WS2 for the control plane | WS2 |
| T-R2 | Provider and Kiorex disagree on whether a webhook arrived | F2 | 2 | 2 | 4 | Durable inbox keeps the raw body and its receipt time; failures are never deleted (Phase 0 finding 1) | NOT_IMPLEMENTED (WS2 P0) | WS2 |
| T-R3 | No record of who changed a secret | F9 | 1 | 2 | 2 | Cloud audit trail (CloudTrail, Huawei CTS) on secret writes; version ids surfaced by `describe()` | Cloud default; enable CTS on Huawei (founder) | founder |

## Information disclosure

| # | Threat | Flow | L | I | Risk | Mitigation | Status | Owner |
|---|---|---|---|---|---|---|---|---|
| T-I1 | Secret value in logs, errors, metrics or status pages | F9, all | 2 | 3 | 6 | `SecretHandle` redacts in String, JSON and inspect; errors carry the reference only; `redactText` on vendor errors; `describe()` returns state only; metric labels exclude values (test) | FIXTURE_TESTED (engine); adoption WS2 | WS2, WS4 |
| T-I2 | PAN or CVV reaches Kiorex (embedded fields, a support form, a pasted screenshot, MOTO by phone) | F1, ops | 1 | 3 | 3 | Hosted checkout only; no PAN fields in the schema; staff policy: never take card numbers by phone or chat; DLP check on support tooling | BUILT (no fields); policy NEEDS_HUMAN | founder |
| T-I3 | Medical data sent to a provider in a description or metadata field | F1, F4 | 2 | 3 | 6 | Provider request builders send an opaque id and amount only; a contract test asserts allowed fields per provider | DONE (`3cb53efe`): port and wire allow-lists in `pay/provider-bound.ts`; every adapter is wrapped; the CI test `provider-bound.unit.spec.ts` covers every adapter with clinical text planted in every input, plus a coverage check; the product API integration test is in `pay-threat6-merchant-choice` | WS2 |
| T-I4 | Cross-tenant read of payments, payouts or statements | F4, F6, F10 | 2 | 3 | 6 | Org-scoped queries; tenant sweep; merchant-specific credentials (scenario E) | LOCAL_TESTED | WS2 |
| T-I5 | Sensitive payment data leaves the residency boundary (DR copy, analytics, logs) | all | 2 | 3 | 6 | Backups and logs stay in-region; no cross-region replication of payment secrets or data without approval | Policy written (DR runbook); infra enforcement at apply | founder |

## Denial of service

| # | Threat | Flow | L | I | Risk | Mitigation | Status | Owner |
|---|---|---|---|---|---|---|---|---|
| T-D1 | Provider outage blocks checkout | F1 | 3 | 2 | 6 | Circuit breaker; safe failover only before anything is sent; status page; `KiorlyPayProviderDown` | BUILT (circuit-open only) | WS2 |
| T-D2 | Secret store outage blocks every payment | F9 | 1 | 3 | 3 | Cache within TTL; optional bounded `maxStaleMs` (off by default, fail closed); VPC endpoint or in-region endpoint; `KiorlyPaySecretResolutionErrors` | Engine FIXTURE_TESTED | WS4, WS2 |
| T-D3 | Webhook flood | F2 | 2 | 2 | 4 | Edge rate limits; cheap signature check first; inbox queue with back-pressure | PARTIAL | WS2 |
| T-D4 | Slow provider holds DB connections (provider call inside the transaction) | F1 | 3 | 2 | 6 | Move the provider call outside the transaction with a persisted attempt (Phase 0 finding 2) | NOT_IMPLEMENTED (WS2 P0) | WS2 |

## Elevation of privilege

| # | Threat | Flow | L | I | Risk | Mitigation | Status | Owner |
|---|---|---|---|---|---|---|---|---|
| T-E1 | A product gains provider credentials and calls the provider directly, bypassing ledger and routing | F10 | 2 | 3 | 6 | Products hold no provider credentials (single execution path); the arch-fitness and scenario J scans flag provider SDKs and secrets in products | PARTIAL (G1, G2: four stacks today) | WS1, WS2, WS5 |
| T-E2 | Developer or CI turns on live mode | F8 | 1 | 3 | 3 | Real mode needs maker-checker; CI has no production credentials; sandbox and live secrets are separate references per environment | BUILT | WS2 |
| T-E3 | Break-glass misuse | F8, F9 | 1 | 3 | 3 | Break-glass role separate from day-to-day roles; every use pages security (`KiorlyPayBreakGlassUsed`); post-use review | Alert defined; role at apply | founder, WS4 |

## Unknown outcomes and double charge (cross-cutting, mandate 15)

The most expensive failure is a payment charged twice because an attempt with an unknown outcome was retried on another provider. Controls: classify every failure; never fail over after anything may have been sent; resolve unknowns by status query or webhook; keep idempotency keys per operation; alert on unresolved unknowns and on more than one capture per intent (`KiorlyPayUnknownOutcomesAccumulating`, `KiorlyPayDuplicateChargeSuspected`). Owner: WS2 (scenario F).

## Top risks to close before any live card payment

1. G16 append-only ledger with per-currency balance (T-T1). WS2.
2. Durable webhook inbox (T-R2, T-S1). WS2.
3. Provider call outside the transaction, with a persisted attempt (T-D4, double charge). WS2.
4. Payment secrets through the cloud-neutral store, with the readiness gate (T-I1, T-D2, G15). WS2 adopting WS4.
5. Checkout redirect allow-list, CSP and script inventory on the redirecting pages (T-S2, PCI). WS2, WS5. CSP, SRI rule and script inventory DONE 4 Dec (kiorex-platform 4c779a90, FIXTURE_TESTED); the provider-host redirect allow-list remains.
6. ~~Provider request field allow-list test: no medical data (T-I3).~~ Done by WS2 (`3cb53efe`), enforced in CI.
