# Kiorly Pay architecture: current state, target state, components, deployment, data ownership, operating models, configuration

Mandate section 42, items 2 to 7, 11 and 15. Part of the set indexed in [`README.md`](README.md). Status as of 3 December 2026; evidence labels follow mandate section 5. **No payment provider has been called from any environment: nothing is SANDBOX_VERIFIED or PRODUCTION_VERIFIED. Gate D stays open.**

Sources for every statement here: [`EVIDENCE_MATRIX.md`](EVIDENCE_MATRIX.md) (WS2, repository evidence), [`WS2_ORCHESTRATION_CORE.md`](WS2_ORCHESTRATION_CORE.md), `kiorex-pay-contract` 1.2.0 (`README.md`, `docs/PROVIDER_ONBOARDING.md`, `src/domain.ts`, `src/ports.ts`), and [`PAYMENTS_AUDIT_2026-12-03.md`](PAYMENTS_AUDIT_2026-12-03.md).

## 1. Current state (item 2)

On 3 December 2026 the audit found four separate payment stacks (G1), three copies of the Paymob wire code (G2) and version drift of `@kiorex/pay-contract` (G7). By the end of 3 December, WS1 and WS2 had done the following:

| Area | Now | Label |
|---|---|---|
| Shared contract | `@kiorex/pay-contract` 1.2.0. It holds 26 capability ports, the provider manifest schema, the canonical state machines, failure classes, ISO 4217 money, SDK utilities, the vendor wire formats (Paymob, Fawry, Stripe), the contract test kit, the webhook simulator, the synthetic provider `kxref` and the product client | VERIFIED_IMPLEMENTED (package); vendors FIXTURE_TESTED |
| Orchestration core | `kiorex-platform/apps/api/src/pay` and `pay/orchestration`. It covers canonical attempts, the control plane, routing, failover rules, the webhook inbox, the append-only ledger, payouts and disputes, saved methods, the product API and product callbacks, all behind flags that default to off | FIXTURE_TESTED / SIMULATED |
| Platform vendor wire code | Re-exports pay-contract `/psp-vendors` (one home, G2 closed on the platform side) | VERIFIED_IMPLEMENTED |
| Clinic (and Nurse) | Since 4 Dec (WS5): a client of the product API through pay-contract 1.3.0 `./client` behind flag `clinic.kiorly_pay_gateway` (off). Own Paymob and Fawry wire code removed; the mock-only `paymob.gateway.ts` remains for mock mode. SaaS checkout, refunds (maker-checker), renewals by saved method and clinic pay links; confirmation only by signed callbacks | FIXTURE_TESTED; joint run on the real platform API SIMULATED |
| Pharmacy, Lab | Since 4 Dec (WS5): thin product API clients (flags `pharmacy.kiorly_pay`, Lab's own, off). Vendor code and re-exports removed. Renewals charge a saved method (MIT) through the product API | FIXTURE_TESTED; joint runs SIMULATED |
| Radiology, Dental | Since 4 Dec (WS5): online deposits, payments, instalments and refunds through the product API (flags `radiology.kiorly_pay`, `dental.kiorly_pay`, off); local ledgers stay as business records, written only from signed callbacks. Kiorex marketplace imaging payment waits for FD-R05 | SIMULATED (joint run on the real platform API) |
| Tax authority documents | Excluded by founder decision ADR-011 (reaffirmed 3 Dec 2026). Kiorex issues bilingual receipts, commission invoices with configurable VAT, and accountant exports | UNSUPPORTED (G6, G20); G22 VERIFIED_IMPLEMENTED (private DB) |

```mermaid
flowchart LR
  subgraph Today["3 Dec 2026: products still on their own gateways"]
    C[Clinic PaymentGateway] -->|bridge, pay-contract 0.1.0| V1[Clinic Paymob copy]
    P[Pharmacy PaymentProvider] --> PC2[pay-contract 0.2.0 vendors]
    L[Lab PaymentProvider] --> PC2
    R[Radiology, Dental] --> LL[local ledgers only]
    K[Kiorex marketplace] --> CORE[Kiorly Pay core, platform]
    CORE --> PC12[pay-contract 1.2.0 psp-vendors]
  end
```

## 2. Target state (item 3)

The target follows mandate section 6: one orchestration boundary, with products as clients of the product API.

```mermaid
flowchart TB
  subgraph Products
    KX[Kiorex web, app, marketplace]
    CL[Kiorly Clinic, Nurse]
    PH[Kiorly Pharmacy]
    LB[Kiorly Lab]
    RD[Kiorly Radiology, Dental]
    EXT[Future external products]
  end
  Products -->|"/api/v1/kiorly-pay/v1, product-key HMAC, Idempotency-Key"| API[Unified product payment API]
  API --> CORE[Orchestration core: intents, attempts, refunds, disputes, payouts, saved methods]
  CORE --> CP[Control plane: providers, accounts, merchants, legal entities, country profiles, routing, overrides, kill switches]
  CORE --> RT[Routing engine: hard constraints then one strategy]
  RT --> SDK[Provider adapters on pay-contract ports]
  SDK --> PSP[Paymob, Fawry, Kashier, Stripe, bank rails, future]
  CORE --> LED[(E31 ledger, append-only)]
  CORE --> REC[E32 reconciliation, settlement import]
  CORE --> INBOX[(Webhook inbox, DLQ)]
  PSP -->|signed webhooks| INBOX
  CORE -->|PaymentIntentStatusChanged, PaymentRefundStatusChanged| Products
  BILL[E29 billing and invoicing, product side] -.-> Products
  SUBS[E33 subscriptions] --> API
```

Rules of the target, each already enforced in code where the label says so:
- A product never calls a provider. All five products use the product API (WS5, 4 Dec, flags off). One exception remains in real mode: Clinic SaaS renewals keep the legacy card charge until a provider token charge is SANDBOX_VERIFIED (`KIORLY_PAY_TOKEN_CHARGE` off).
- A capture, void, refund or inquiry always goes to the payment's original provider account. This is enforced by the orchestrator (FIXTURE_TESTED).
- There is no failover after an unknown outcome (`failure-class.ts`, scenario F, FIXTURE_TESTED).
- Enabling or disabling an approved provider is a control-plane change, with no product redeploy (scenario B, FIXTURE_TESTED). A new adapter is code and needs an orchestration-core deploy.
- There is one engine per financial concern: E30 Kiorly Pay, E31 ledger, E32 reconciliation, E29 billing and invoicing, E33 subscriptions. No second copy of any of them.

## 3. Logical components (item 4)

| Component | Code | Owner | State |
|---|---|---|---|
| Product payment API | `pay/orchestration/pay-product-api.controller.ts`; flag `KX_PAY_ORCHESTRATION` | WS2 | FIXTURE_TESTED |
| Orchestrator (attempts, unknown-outcome job) | `pay/orchestration/pay-orchestrator.service.ts` | WS2 | FIXTURE_TESTED |
| Control plane | `pay/orchestration/pay-control-plane.service.ts`, `control-plane.ts`, `types.ts`; growth-config kind `PAY_CONTROL_PLANE` | WS2 | FIXTURE_TESTED |
| Routing engine | `pay/orchestration/routing.ts` (pure, deterministic) | WS2 | FIXTURE_TESTED |
| Failure classification | `pay/failure-class.ts`; pay-contract `failure.ts` | WS1, WS2 | FIXTURE_TESTED |
| Webhook inbox, DLQ, replay | `pay/pay-webhook-inbox.service.ts`; flag `KX_PAY_WEBHOOK_INBOX` | WS2 | FIXTURE_TESTED |
| Legacy deposit path (PayService) | `pay/pay.service.ts` | WS2 | VERIFIED_IMPLEMENTED (mock PSP) |
| Ledger (E31) | `pay/ledger.ts`, `pay-ledger.ts`; migration `20270506091500_pay_ledger_append_only` | WS2 | VERIFIED_IMPLEMENTED (private DB) |
| Settlement import, reconciliation (E32) | `pay/settlement-import.ts`, `pay-reconcile.service.ts` | WS2 | VERIFIED_IMPLEMENTED; real file layouts BLOCKED_EXTERNAL |
| Payouts and disputes | `pay/pay-payouts.service.ts`; flag `KX_PAY_PAYOUT_LIFECYCLE` | WS2 | SIMULATED (payout-file rail) |
| Saved methods (G4) | `PaymentMethodToken`; product API `saved-methods` | WS2 | SIMULATED |
| Commissions | `kiorex-platform/apps/api/src/commissions` | WS2 | VERIFIED_IMPLEMENTED; split settlement BLOCKED_EXTERNAL (counsel) |
| Financial documents (receipts, commission invoices, accountant CSV) | `kiorex-platform/apps/api/src/finance-documents` | WS3 | VERIFIED_IMPLEMENTED (private DB) |
| Payment secrets | `pay/pay-secrets.ts` over `@kiorex/engines` `secretStore` | WS2, WS4 | FIXTURE_TESTED |
| Metrics and alerts | `pay/pay-metrics.service.ts`; `platform/observability/payments` | WS2, WS4 | BUILT, not deployed |
| Provider Adapter SDK, client SDK, test kit | `kiorex-pay-contract` (`ports.ts`, `manifest.ts`, `sdk/`, `testkit/`, `client/`, `reference/`) | WS1 | VERIFIED_IMPLEMENTED |
| Payment Control Center (ops console) | `kiorex-platform/apps/ops` `/pay-control` | WS6 | BUILT, every panel on a WS2 API (9fe5490b); FIXTURE_TESTED, not run against a real API and database |

## 4. Deployment (item 5)

```mermaid
flowchart LR
  subgraph Test["kx-test (AWS eu-central-1)"]
    APIT[kiorex-platform API: pay core in-process] --> DBT[(Postgres)]
    APIT --> SMT[AWS Secrets Manager]
  end
  subgraph EgyptProd["kx-pro Egypt (Huawei Cloud, planned)"]
    APIP[kiorex-platform API] --> DBP[(Postgres)]
    APIP --> CSMS[Huawei CSMS + KMS]
  end
  PSPs[PSP sandboxes or live] -->|webhooks| APIT
  PSPs -->|webhooks| APIP
```

- The payment core is a module inside the `kiorex-platform` API (no separate microservice), as the mandate's "modular boundaries over unnecessary microservices" asks. It scales horizontally with the API. Webhooks are acknowledged after durable storage and processed by a background job (inbox).
- Secrets are referenced as `secret:/kiorex/<env>/<purpose>` and resolved through the store the deployment binds (`SECRET_STORE` = `aws-sm`, `huawei-csms` or `local`). A bare or cloud-pinned reference is refused. IaC modules `infra/tofu/modules/payment_secrets/{aws,huawei}` exist, validated but never applied (WS4).
- Environments are SIMULATED, SANDBOX and LIVE per provider account (`KX_PAY_ENVIRONMENT`). Pilot and production refuse real mode without a bound secret store, and real mode also needs the two-person `INTEGRATION_MODES` approval.
- Status: only Kiorly Clinic is deployed (kx-test). No payment code has been deployed with real providers. The Huawei Egypt region, CSMS endpoint host and IAM action names are UNVERIFIED (WS4 founder actions). DR and backup: [`PAY_DR_RUNBOOK.md`](PAY_DR_RUNBOOK.md).

## 5. Data ownership (item 6)

| Entity | Authoritative owner | Store | Notes |
|---|---|---|---|
| PaymentIntent lifecycle | Kiorly Pay core (`PayService`) | platform `PaymentIntent` | The orchestrator only adds attempts and routing |
| PaymentAttempt history (provider, account, adapter version, merchant, config version, routing decision) | Orchestrator | `PaymentAttempt` (fixed once written by trigger; no delete) | Never reassigned |
| RoutingDecision | Routing engine | `PayRoutingDecision` | All candidates and rejection reasons |
| Refund | Kiorly Pay core | `Refund` (unique idempotency key) | Cumulative refunds never above the captured amount |
| Dispute, chargeback | Kiorly Pay core | `PaymentDispute` | Vendor notices BLOCKED_EXTERNAL |
| Payout | Kiorly Pay core | `Payout` (REQUESTED to RECONCILED) | SUBMITTED is not evidence of receipt |
| Ledger entries (marketplace, standalone, SaaS books) | E31 | `LedgerTx`, `LedgerEntry` (append-only, balanced per currency) | Corrections are reversals |
| Settlement and reconciliation records | E32 | `PspSettlementFile`, `PspSettlementLine`, `ReconciliationRun` | |
| Saved method token | Kiorly Pay core | `PaymentMethodToken` (no PAN; MIT needs consent by CHECK) | Bound to one provider account |
| Providers, accounts, merchants, legal entities, country profiles, routing policy | Control plane | growth-config `PAY_CONTROL_PLANE` versions | Maker-checker, immutable versions |
| Commission claims, runs, invoices | Commissions engine | `CommissionClaim`, `CommissionRun`, `CommissionAttempt` | Invoice documents: finance-documents (WS3) |
| Patient and clinic invoices, front-desk collections | E29 in each product (Clinic `invoices/*`, Pharmacy, Lab billing) | product databases | Products keep their own ledgers; they post to Kiorly Pay only through the product API |
| Subscriptions (Kiorly SaaS) | E33 in the Clinic (`subscriptions/*`); Pharmacy and Lab ports | product databases | Real recurring charge goes through saved methods (WS5) |
| Webhook events | Webhook inbox | `PayWebhookInbox` (encrypted body) | Acknowledged after durable storage |

Product ledgers and the Kiorly Pay ledger: a product records its own business event (an invoice paid). Kiorly Pay records the money movement (captured, refunded, paid out) in its ledger. Each side is keyed by the PaymentIntent id, so neither books the other's entry (no double accounting).

## 6. Engine dependency map (item 7)

```mermaid
flowchart LR
  E30[E30 Kiorly Pay core] --> E31[E31 Ledger]
  E30 --> E32[E32 Reconciliation]
  E30 --> CTR["@kiorex/pay-contract 1.2.0"]
  E30 --> ENG["@kiorex/engines: outbox, inbox, audit, flags, secretStore"]
  E30 --> CONTRACTS["@kiorex/contracts: payment events, OpenAPI kiorly-pay.v1"]
  E30 --> GC[Growth-config engine: maker-checker for PAY_CONTROL_PLANE]
  E30 --> MKT[Market registry: EG, SA, AE]
  COM[Commissions] --> E30
  COM --> E31
  FD[Finance documents, WS3] --> COM
  FD --> E30
  E29[E29 Billing and invoicing, products] -->|product API| E30
  E33[E33 Subscriptions] -->|saved-method charge| E30
  BOOK[Booking] -->|deposit, capture on confirm| E30
  PASS[Passport] -.->|patient token owner, WS5| E30
```

The engine registry is `platform/traceability/engine-registry.json`. Payment engines must keep one owner each (fitness check in `platform/test/fitness.test.ts`).

## 7. Operating models (item 11)

| | A. Kiorly standalone | B. Kiorex marketplace | C. Kiorly SaaS billing |
|---|---|---|---|
| Who sells | The provider organisation (clinic, pharmacy, lab) to its patient | The provider, booked through Kiorex | Kiorly to the provider organisation |
| Merchant of record | The provider, on its own provider account or an approved sub-merchant | The provider; Kiorex earns a commission | Kiorly's legal entity |
| Ledger book | `STANDALONE:<merchant>:*`, the merchant's own record, never paid out by Kiorex, no commission | The existing marketplace accounts (held deposits, payable, commission) | `SAAS:<tenant>:*` |
| Settlement | Provider settles the merchant directly | Direct merchant settlement and a separate commission (netted from payouts or invoiced). Split settlement only after counsel (G23) | Provider settles Kiorly |
| Commission | None | Configurable rules (commissions engine) | n/a |
| Status | Modelled in the ledger and control plane (FIXTURE_TESTED); products still use their own gateways | BUILT with mock PSPs; payouts SIMULATED | E33 BUILT; real recurring charge SIMULATED (G4) |

No Kiorex entity holds third-party funds without counsel approval and a licensed partner (mandate section 18, LG-INT-PAY-19).

## 8. Configuration inheritance (item 15)

Configuration lives in one maker-checker document, `PAY_CONTROL_PLANE`. Overrides are scoped by these dimensions, from broadest to narrowest (`SCOPE_DIMENSIONS` in `orchestration/types.ts`):

`region` → `country` → `legalEntityId` → `product` → `vertical` → `tenantRef` → `merchantId` → `providerAccountId` → `method` → `currency` → `environment`

```mermaid
flowchart TB
  G[Global defaults in the document] --> RG[region] --> CO[country profile] --> LE[legal entity] --> PR[product] --> VE[vertical] --> TE[tenant] --> ME[merchant] --> PA[provider account] --> MT[method] --> CU[currency] --> EN[environment]
  LOCK{{"Locked override at a broad scope:<br/>security, regulatory, commercial"}} -.->|cannot be loosened below| EN
  KS{{Kill switch: one person sets, a second lifts}} -.->|overrides routing| EN
```

- The narrower scope wins, unless a broader override is **locked**. A locked security, regulatory or commercial restriction cannot be loosened lower down (validated in `control-plane.ts`).
- Every change is a new version: draft, submit, approval by a different super admin, effective date, diff, rollback as a new version, dry run with a routing simulation, and propagation monitoring. A version that no longer validates is never applied (last-known-good, audited).
- Secrets are never in the document, only references (section 4).
- Each invoice reads the configuration in force at its issue time (`inForce(at)`), so a later change never alters a reprint (WS3).
- Legacy per-PSP settings (`psp-config.ts`: code, env, `*` row, market row) still drive the legacy deposit path. Marketplace deposits and orders can be orchestrated instead (`KX_PAY_MARKETPLACE_ORCHESTRATED`, off); the legacy path is retired only after the cutover in [`PAY_MIGRATION_STRATEGY.md`](PAY_MIGRATION_STRATEGY.md).
