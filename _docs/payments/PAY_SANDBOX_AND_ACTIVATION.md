# Kiorly Pay sandbox setup and production activation

Mandate section 42 items 32 and 33, and section 35. Part of the set indexed in [`README.md`](README.md). This document covers the engineering and configuration steps. The commercial and regulatory steps for each provider are in [`FOUNDER_CHECKLIST.md`](FOUNDER_CHECKLIST.md). **As of 4 December 2026 no sandbox account exists for any provider, so nothing below has been run against a real sandbox.**

## 1. Modes and environments

| Setting | Values | Where | Rule |
|---|---|---|---|
| `KX_PAY_ENVIRONMENT` | `SIMULATED` (default), `SANDBOX`, `LIVE` | orchestration core | Selects which provider accounts are eligible (each account carries its environment) |
| `PAYMENT_MODE` (legacy `PSP_MODE`) | `mock` (`sandbox-fake`) or `real` | legacy deposit path | `mock` serves a fake hosted checkout from the API |
| `PAYMENT_PROVIDER` | `vendor` | legacy path | Uses the native Paymob and Fawry clients and the neutral contract for the others |
| `SECRET_STORE` | `aws-sm`, `huawei-csms`, `local` | host wiring | Without it, payment secrets must be explicit `env:` references. Pilot and production refuse real mode without a bound store |
| `SECRET_ENVIRONMENT` | `test`, `pilot`, `prod` | host wiring | Environment segment of every reference. Without it, sandbox maps to `test` and live to `prod` |
| `INTEGRATION_MODES` | approved record per adapter key | Integrations Control Center | Real mode needs this two-person approval. `INTEGRATION_MODES_EXEMPT=true` works outside production only and is ignored in production |

Isolation rules (mandate section 35):
- local and test are never live;
- pilot is live only with explicit approval;
- production is never simulated or sandbox for real transactions;
- production credentials are never in test;
- synthetic data only in sandboxes.

A sandbox payment is never reconciled against a live report (`PaymentIntent.pspMode`).

## 2. Secret references

Every payment secret is a reference, never a value. With a bound store the form is:

`secret:/kiorex/<SECRET_ENVIRONMENT>/<purpose>`, for example `secret:/kiorex/test/paymob-secret-key`

The catalogue of purposes is `kiorex-platform/apps/api/src/pay/psp-config.ts` `PSP_SECRETS`:

| Provider | Purpose (container name) | Runtime variable |
|---|---|---|
| Paymob | `paymob-secret-key`, `paymob-public-key`, `paymob-hmac-secret`, `paymob-integration-ids` | `PAYMOB_SECRET_KEY`, `PAYMOB_PUBLIC_KEY`, `PAYMOB_HMAC_SECRET`, `PAYMOB_INTEGRATION_IDS` |
| FawryPay | `fawry-merchant-code`, `fawry-secure-key` | `FAWRY_MERCHANT_CODE`, `FAWRY_SECURE_KEY` |
| InstaPay (neutral HTTP) | `instapay-api-key`, `instapay-webhook-secret` | `INSTAPAY_API_KEY`, `INSTAPAY_WEBHOOK_SECRET` |
| Bank IPN | `bank-ipn-webhook-secret` | `BANK_IPN_WEBHOOK_SECRET` |
| Card gateway (neutral) | `cardgw-api-key`, `cardgw-webhook-secret` | `CARDGW_API_KEY`, `CARDGW_WEBHOOK_SECRET` |
| Stripe | `stripe-secret-key`, `stripe-webhook-secret` | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` |
| Kiorex Pay HTTP | `kiorexpay-api-key`, `kiorexpay-webhook-secret` | `KIOREXPAY_API_KEY`, `KIOREXPAY_WEBHOOK_SECRET` |
| All | `payment-fingerprint-pepper`, `pay-link-secret` | `PAYMENT_FINGERPRINT_PEPPER`, `PAY_LINK_SECRET` |
| Kashier (orchestration adapter) | per-account `secretRefs` in the control plane | `KASHIER_MERCHANT_ID`, `KASHIER_PAYMENT_API_KEY`, `KASHIER_SECRET_KEY` (+ `KASHIER_WEBHOOK_URL`, `KASHIER_REDIRECT_URL`) |

Containers are created by the IaC module `infra/tofu/modules/payment_secrets/{aws,huawei}` (validated, never applied). Values are put in by a human, following [`PAY_SECRET_ROTATION_RUNBOOK.md`](PAY_SECRET_ROTATION_RUNBOOK.md). Never paste a value into chat, a ticket or a repository.

Readiness gate: a provider whose references do not all resolve gets the Unconfigured adapter, which fails closed.

## 3. Sandbox setup (item 32), per provider

```mermaid
flowchart LR
  A[Founder: sandbox account at the provider<br/>FOUNDER_CHECKLIST] --> B[Ops: put sandbox values into<br/>secret:/kiorex/test/... containers]
  B --> C[Webhook URL in the provider sandbox dashboard:<br/>https://api-host/api/v1/pay/webhooks/psp]
  C --> D[Control plane: provider account<br/>environment SANDBOX, lifecycle CONFIGURED to SANDBOX_PENDING]
  D --> E[Contract kit in SANDBOX mode<br/>pay-contract testkit]
  E --> F{0 FAIL, NOT_EXERCISED explained?}
  F -->|yes| G[SANDBOX_VERIFIED with the dated report<br/>in the manifest note and the tracker]
  F -->|no| H[Fix the adapter; stays SANDBOX_PENDING]
```

Steps:
1. The founder opens the provider's test account (see the checklist). Engineering never creates accounts.
2. Ops puts the sandbox values into the `test` containers.
3. Ops registers the webhook URL with the provider. The route is `POST /api/v1/pay/webhooks/{psp}`; `{psp}` is `paymob`, `fawry`, `stripe`, `instapay`, `card`, `bank_ipn` or `kiorex_pay`. Kashier's webhook URL comes from its account configuration.
4. Ops proposes a control-plane version with the provider account (environment SANDBOX), its capability grants and a merchant link. A second super admin approves it.
5. Engineering runs the shared contract kit (`@kiorex/pay-contract/testkit`) in SANDBOX mode against the account, plus the webhook simulator cases (valid, tampered, wrong secret, missing signature, stale, duplicate, out of order). The run must be isolated: never in the main CI, and never with live credentials.
6. With 0 FAIL and every NOT_EXERCISED row explained, record the dated run in the manifest note and the tracker, and move the account to SANDBOX_VERIFIED. Without a real interaction, the label stays FIXTURE_TESTED.
7. Close each NEEDS_VERIFY item the manifest lists on the first sandbox run:
   - Paymob: capture and void on auth integrations.
   - Fawry: token charge signature order.
   - Kashier: webhook amount unit, session response fields, and the order id used for refunds.

Gate D needs a real PSP sandbox run, and also counsel approval of the funds flow (founder decision, 3 Dec 2026).

## 4. Production activation (item 33)

Production activation fails closed. Each step below is a precondition of the next.

```mermaid
flowchart TB
  P1[Company registration and provider production account<br/>FOUNDER_CHECKLIST] --> P2[Counsel: funds flow and licensing approved<br/>LG-INT-PAY-19, Gate D]
  P2 --> P3[Production values in secret:/kiorex/prod/...<br/>Huawei CSMS for Egypt, bound store]
  P3 --> P4[Provider account environment LIVE in a control-plane version:<br/>merchant ids, integration ids, callback URLs, fees,<br/>refund window, capture policy, 3DS policy]
  P4 --> P5[Capability layers: contractApproved, sandboxVerified,<br/>productionApproved, operational]
  P5 --> P6[Lifecycle CERTIFIED then APPROVED, maker-checker]
  P6 --> P7[INTEGRATION_MODES real-mode approval for the adapter key<br/>two people]
  P7 --> P8[Smoke test: one small real payment and its refund<br/>on an internal merchant, reconciled]
  P8 --> P9[Routing rule with canary scope, then ACTIVE]
  P9 --> P10[Market flag on: founder decision]
```

Production configuration that must be decided by a human; none of it ships with a value:

| Item | Launch-guide row |
|---|---|
| Fees per provider account (`null` until set) | LG-INT-PAY-3 |
| Refund windows | LG-INT-PAY-4 |
| Capture policy | LG-INT-PAY-5 |
| 3-D Secure policy | LG-INT-PAY-8 |
| Wallet integration ids | LG-INT-PAY-15 |
| Settlement file layouts | LG-INT-PAY-10 |
| Bank IPN specification | LG-INT-PAY-14 |
| Fraud calibration | LG-INT-PAY-17 |
| Commission defaults and modes | LG-COM-1 to LG-COM-14 |

Rollback at any point: a control-plane version that removes the routing rule or disables the account, or the kill switch. Products are unaffected, and open payments are still serviced on their original account (scenario C).

**What configuration cannot do.** A provider capability that is not implemented in its adapter (for example disputes for Paymob and Fawry, or Kashier status inquiry) needs adapter code and a core deploy. It is never activated by configuration alone.
