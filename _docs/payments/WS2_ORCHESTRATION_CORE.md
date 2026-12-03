# Kiorly Pay WS2: orchestration core and control plane (3 December 2026)

This is the engineering reference for what WS2 built in `kiorex-platform/apps/api/src/pay`. WS7 folds it into the mandate's document set. Evidence labels follow the mandate. **No provider has been called; nothing here is SANDBOX_VERIFIED.** Gate D stays open.

## 1. Flags and environment (all default off)

| Flag | Effect when `true` |
|---|---|
| `KX_PAY_WEBHOOK_INBOX` | A verified PSP webhook is stored before the PSP gets its answer, so it is acknowledged only after it is durably saved. Our own retries handle failures, a business rejection goes straight to DEAD, and ops can replay an event once a written reason is given. |
| `KX_PAY_ORCHESTRATION` | Turns on the product payment API `/api/v1/kiorly-pay/v1/*`, the orchestrator, and the job that resolves unknown outcomes. |
| `KX_PAY_ENVIRONMENT` | `SIMULATED` (default), `SANDBOX` or `LIVE`. It selects which provider accounts are eligible. |
| `KX_PAY_DEPOSIT_ROUTING` | G10: the booking deposit checkout orders PSPs by the unified routing (organisation preference, observed success). |
| `KX_PAY_CAPTURE_ON_CONFIRM` | G9: an AUTHORIZED deposit is captured when the clinic confirms the booking. The capture goes through the outbox, once per payment. |
| `KX_PAY_PAYOUT_LIFECYCLE` | G3: payouts start REQUESTED and go through the full state machine and the payout-file rail. |

With every flag off, the legacy paths behave exactly as before. The full integration suite passes at the commit listed in the tracker.

## 2. Data (three additive migrations)

- `20270506091500_pay_ledger_append_only`: UPDATE and DELETE on `LedgerTx` and `LedgerEntry` are refused (`LEDGER_APPEND_ONLY`). The only exception is the demo purge: rows keyed `demo:%`, inside a transaction that set `kiorex.ledger_demo_purge`. Balance is now checked per currency. Corrections are reversals (`reverseLedgerTx`).
- `20270506092000_pay_webhook_inbox`: `PayWebhookInbox`. The event and the raw body are AES-GCM encrypted, and there is one row per (psp, eventId).
- `20270506093000_pay_canonical_model`:
  - `PaymentAttempt`: provider, provider account, adapter version, merchant, config version and routing decision. A trigger fixes these once written; attempts cannot be deleted, and a final state cannot be reopened.
  - `PayRoutingDecision`.
  - `PayKillSwitch`: a CHECK constraint requires two people to lift it.
  - `PaymentMethodToken`: never a PAN. Merchant-initiated charges need recorded consent (CHECK).
  - New columns on `PaymentIntent`, `Payout` and `PaymentDispute`, and a link from `CommissionSavedMethod`.

Authoritative ownership: the attempt history is owned by WS2. The PaymentIntent lifecycle is owned by PayService; the orchestrator only adds attempts and routing. The ledger keeps one book per operating model:
- MARKETPLACE: the existing accounts.
- STANDALONE: `STANDALONE:<merchant>:*`, the merchant's own record. It is never paid out by Kiorex and carries no commission.
- SAAS: `SAAS:<tenant>:*`.

## 3. Control plane

The control plane is the growth-config kind `PAY_CONTROL_PLANE` at GLOBAL scope, running on the existing maker-checker engine. That engine provides:
- draft and submit by a super admin;
- approval by a different super admin;
- effective dates;
- immutable versions (database trigger);
- diff;
- rollback as a new version;
- a propagation monitor.

The document holds legal entities, providers (adapter and version), provider accounts, merchants with their provider accounts, country payment profiles, routing policy, scoped overrides (with locks) and restrictions. Each provider account carries its environment, lifecycle, countries, currencies, operating models, ownership, secret reference names, capability grants (eight eligibility layers), limits and cost.

`PayControlPlaneService` adds the following on top of the engine:
- typed validation;
- transition checks: lifecycle moves (strict for LIVE accounts), no removal of an account history refers to, and provider, legal entity and environment fixed per account;
- retirement only when nothing is open: unknown or pending attempts, open refunds or disputes, payouts in flight, authorised payments not yet captured;
- dry run, with a routing simulation of recent payments;
- last-known-good: a version that no longer validates is never applied, and the event is audited;
- kill switches: one person turns one on, and a different second person lifts it.

Lifecycle (mandate section 16): ACTIVE and DEGRADED take new payments. SUSPENDED, DRAINING and DISABLED still serve captures, voids, refunds, inquiries, webhooks, disputes, settlement and payouts. RETIRED only records late webhooks and reports.

## 4. Routing and failover

`routing.ts` is pure and deterministic. It applies hard constraints first:
- lifecycle and kill switch;
- environment, country, currency and amount limits;
- capability and method, with all eight eligibility layers (production approval only for LIVE);
- country profile and legal entity;
- the merchant's accounts and restrictions.

It then applies one strategy: PRIORITY, WEIGHTED (deterministic bucket per payment), MERCHANT_PREFERENCE, SUCCESS_RATE (needs a minimum number of samples) or COST (an unknown fee is never treated as cheaper). Canary, shadow (recorded beside the live decision, never sent) and an ops override are supported. Every live decision is stored with all candidates and the reasons each one was rejected.

Failover (`failure-class.ts`, same class names as pay-contract 1.0.0):
- A provider call runs outside any database transaction, after its attempt row has been committed.
- Failover to the next account happens only when the call provably did nothing: breaker open, rate limited, or rejected as 400/401.
- A timeout, connection reset, 5xx or unreadable 2xx is UNKNOWN. The payment becomes UNKNOWN, no other provider is tried, and only the original account resolves it (inquiry or verified webhook), with reconciliation after 24 h.
- A decline is final.
- Captures, voids, refunds and inquiries always use the payment's own provider account.

## 5. Product API (agreed with WS1)

The API lives under `/api/v1/kiorly-pay/v1`. It is signed with the product-key HMAC (`X-Kiorex-Product-Key`, `signControlPlaneRequest`) and requires `Idempotency-Key` on every POST; reusing a key for a different body returns 409 `IDEMPOTENCY_KEY_REUSED`.
- `GET methods`
- `POST payment-intents`; `GET payment-intents/:id`; `POST payment-intents/:id/confirm`, `/capture`, `/cancel`, `/refunds`
- `GET refunds/:id`

Intent states: REQUIRES_METHOD, REQUIRES_ACTION, PROCESSING, AUTHORIZED, SUCCEEDED, PARTIALLY_REFUNDED, REFUNDED, CANCELED, FAILED, UNKNOWN. A product sees only its own organisation's payments.

Error codes added for WS1's OpenAPI: FEATURE_DISABLED (404), IDEMPOTENCY_KEY_REQUIRED (400), IDEMPOTENCY_KEY_REUSED (409), MERCHANT_NOT_CONFIGURED, MERCHANT_NOT_ACTIVE, NO_ELIGIBLE_PROVIDER (422), MERCHANT_SCOPE (403), PAYMENT_NOT_FOUND, REFUND_NOT_FOUND (404), NOT_AUTHORIZED, NOT_CANCELABLE, NOT_REFUNDABLE, DISPUTE_OPEN, PROVIDER_LIFECYCLE, ADAPTER_UNAVAILABLE (409), REFUND_EXCEEDS_CAPTURE, PARTIAL_REFUND_NOT_SUPPORTED, INVALID_AMOUNT, UNSUPPORTED_CURRENCY (400).

## 6. Adding a provider (scenario A)

1. Write one adapter file that calls `registerAdapter({adapter, version}, factory)` (example: `orchestration/adapters/kashier.ts`) and import it once from the orchestrator.
2. Put the credentials in the secret store as references.
3. Propose a control-plane version that adds the provider, its account (with capability layers), the merchant links and a routing rule. Run the dry run first.
4. A second super admin approves it.
5. For LIVE, also approve INTEGRATION_MODES for the adapter's key (two people).

No product, booking, order or ledger change is needed. The synthetic provider (`adapter: synthetic`, SIMULATED only) is the reference implementation. WS1's `@kiorex/pay-contract/reference` is the shared one.

## 7. Second Egypt provider: Kashier (step 9)

`orchestration/adapters/kashier.ts` was written only from developers.kashier.io (the pages are cited in the file).
- FIXTURE_TESTED, including the documentation's own HMAC test vector for the order hash.
- Covers hosted payment sessions, webhook signature (sorted `signatureKeys`, URL-encoded values, HMAC-SHA256 with the Payment API Key), the redirect signature, and refund (`PUT fep/v3/orders/:kashierOrderId`).
- Open points are recorded rather than guessed:
  - the unit of the webhook amount (a wrong reading is refused as a mismatch, never captured);
  - the session response fields beyond `sessionUrl`, so no status capability is declared;
  - the mapping to Kashier's order id needed for refunds (REFUND declared not implemented until it is mapped).
- **BLOCKED_EXTERNAL:** a Kashier test merchant account (merchant.kashier.io/signup), the Payment API Key and Secret Key as secret references, and an INTEGRATION_MODES approval for `KASHIER`.

## 8. Known limits (honest list)

- SANDBOX and LIVE accounts still resolve credentials per PSP from the environment, so there is one account per provider per environment. Per-account secret references need WS4's secret store port.
- Product notifications for orchestrated payments are an audit row and an outbox hook only. WS5 wires the product callbacks.
- Commission netting reserved on a payout is not released when that payout fails (FAILED/RETURNED). Finance handles it by hand for now.
- The OpenAPI document and the web/ops generated clients were not regenerated, because those apps are edited by other sessions.
- The Clinic, Pharmacy and Lab still use their own gateways. WS5 moves them onto the product API.
