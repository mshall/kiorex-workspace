# Kiorly Pay and platform payments audit, 3 December 2026

> **Correction, 3 Dec 2026 (WS3):** this audit missed founder decision ADR-011 / FD-02 (no tax-authority integration in any product, reaffirmed 19 Nov 2026 and again by the founder on 3 Dec 2026), which build-failing `no-tax-authority` guard tests enforce in Clinic, Platform, Pharmacy, Lab and `platform/test/fitness.test.ts`. G6, G20, J18, PAY-B07 and PAY-B18 below are therefore **not gaps**: they are UNSUPPORTED by founder decision. Where this audit recommends an e-invoice port, an ETA adapter, ETA registration and signer, or a ZATCA or FTA adapter, read it as excluded. What remains in scope is configurable VAT lines, tax registration numbers on documents, Arabic and English financial documents (G22) and accountant exports; see `PAY_PROGRAMME_TRACKER.md` WS3.


Role: Principal Payments Architect and Fintech Engineering Lead (Kiorex and Kiorly).
Scope: every repository in the workspace at its `origin/main` tip on 3 Dec 2026 (Clinic `kiorex`/`main` b29e964c and later, kiorex-platform 6ac88516, kiorly-pharmacy ffa4bac, kiorly-lab 15d5d1a, kiorly-radiology a407f75, kiorex-pay-contract 243b3d1 (0.2.0), kiorex-contracts c90fa2c, kiorex-engines ac7b3fe, kiorly staff app a8e0b64, kiorex-account ef39734, infra).
Method: read-only. Every claim cites a path. Labels: BUILT (code exists), LOCAL_TESTED (tests run on a private database or with fixtures), FIXTURE_TESTED (vendor wire format tested against documentation-derived fixtures, never against the vendor), NOT_BUILT, NEEDS_HUMAN (decision, account or counsel). **No payment vendor has ever been called from any environment.** Nothing here is legal advice.

## 1. Executive summary

1. **Kiorex Pay is a real, deep engine, not a stub.** `kiorex-platform/apps/api/src/pay` (28 files) and `apps/api/src/commissions` (28 files) hold a vendor-neutral PSP adapter contract, adapters for Paymob, Fawry, Stripe, InstaPay, a neutral card gateway and a bank IPN rail, a double-entry ledger with a balance constraint at commit, refunds, disputes, settlement import, reconciliation, payouts, pay links, routing, a shadow fraud scorer, deposits and a full commission engine. Configuration and secrets are layered and by reference; real mode is maker-checker gated. Maturity: BUILT and LOCAL_TESTED, providers FIXTURE_TESTED.
2. **The platform has four payment stacks, not one.** Kiorex Pay (`PspAdapter`), the Clinic SaaS billing gateways (`PaymentGateway`, with its own Paymob code), the Pharmacy and Lab `PaymentProvider` ports, and the subscription charge ports of Pharmacy and Lab (`BillingChargePort`, real mode deliberately unwired). The shared package `@kiorex/pay-contract` already unifies the wire formats for Pharmacy and Lab and bridges the Clinic, but Kiorex Pay still carries its own Paymob implementation and the package versions drift (0.1.0 in platform and Clinic, 0.2.0 in Pharmacy and Lab, absent in Radiology/Dental).
3. **Sandbox readiness is high for Egypt card and wallet acceptance**, and low for: recurring and saved-method charging, payouts to banks, tax e-invoicing (Egypt ETA), Apple Pay and Google Pay, BNPL, and every Saudi and UAE payment rail. Radiology and Dental money stays local (no Kiorex Pay path).
4. **What blocks production is mostly outside code**: merchant accounts, keys, the counsel and Central Bank of Egypt funds-flow review (LG-INT-PAY-19, LG-COM-3), fee values, settlement file layouts, and Gate D, which the founder kept open on 3 Dec until a real PSP sandbox run and counsel approval.
5. **Recommendation:** do not build a new engine. Converge the four stacks on one Kiorly Pay gateway behind `@kiorex/pay-contract`, add the five missing capability ports (saved method, payout, e-invoice, wallet tokens, market PSP), and run every vendor through recorded-sandbox contract tests that switch to live by configuration only.

## 2. Inventory: what exists, with evidence and maturity

### 2.1 Kiorex Pay (marketplace payments), kiorex-platform

| Capability | Evidence | Maturity |
|---|---|---|
| Vendor-neutral PSP contract: checkout, webhook verify, refund, capture, void, status, capability flags | `apps/api/src/pay/psp-types.ts` | BUILT |
| Paymob adapter: intention checkout, wallets through Paymob integration ids, auth and capture, void, inquiry-based idempotent refund, HMAC-SHA512 callback | `pay/psp.vendors.ts` (PaymobPspAdapter), `common/providers/vendors/paymob.ts` | FIXTURE_TESTED |
| Fawry adapter (charge, status, refund, signed callback, staging host) | `psp.vendors.ts`, `common/providers/vendors/fawry.ts` | FIXTURE_TESTED |
| Stripe adapter (checkout session, signature, capture, refund, ignored-event handling) | `psp.vendors.ts`, `common/providers/vendors/stripe.ts` | FIXTURE_TESTED |
| InstaPay and neutral card gateway (URL is configuration) | `pay/psp-http.ts` (HttpPspAdapter) | FIXTURE_TESTED |
| Bank IPN rail (signed webhook, file ingest, reversals) | `pay/psp-bank-ipn.ts`, `@kiorex/pay-contract` `bank-ipn.ts` | LOCAL_TESTED, bank layout NEEDS_HUMAN (LG-INT-PAY-14) |
| Layered configuration per PSP and market: order, sandbox or live, currencies, fees (null means unset), 3DS, capture mode, refund window, timeouts, retries, replay window, breaker, polling, settlement file format | `pay/psp-config.ts`, `psp-config.service.ts`, Prisma `PspSetting` | BUILT |
| Secrets by reference only (`/kiorex/<env>/<purpose>` in Secrets Manager) | `psp-config.ts` `PSP_SECRETS`, `SECRET_REF_PATTERN` | BUILT |
| Real-mode approval (`INTEGRATION_MODES`, maker-checker, fails closed) | `common/providers/mode-guard.ts`, `pay/mode-guard.unit.spec.ts` | BUILT, tested |
| Circuit breaker and call recorder | `pay/psp-breaker.ts`, `pay/psp-recorder.ts` | BUILT |
| Double-entry ledger, single-sided entries, transaction balanced at commit (deferred constraint trigger) | Prisma `LedgerTx`, `LedgerEntry`; migration `20261119135817_init` lines 735-744; `pay/ledger.ts`, `pay-ledger.ts` | BUILT; Gate D suite `8619b3c2` LOCAL_TESTED |
| Payment intents with deposits, release, forfeit, review hold, reward, sponsored and corporate tenders, card facts (hashed fingerprint, brand, last4, 3DS), PSP mode | Prisma `PaymentIntent`; `pay/deposit-allocation.ts` | BUILT |
| Refunds (idempotency key, allocation, refund destination choice: card or credit) | `Refund`, `pay/refund-allocation.ts`, `refund-destination.*` | BUILT |
| Disputes and chargebacks (holds, evidence due date, WON or LOST) | `PaymentDispute`; chargeback webhooks only from the card gateway | BUILT; Paymob and Fawry notices NEEDS_HUMAN (LG-INT-PAY-6) |
| Settlement file import with per-PSP column mapping, reconciliation runs (PSP daily, booking nightly) | `pay/settlement-import.ts`, `pay-reconcile.service.ts`, `PspSettlementFile`, `PspSettlementLine`, `ReconciliationRun` | BUILT; real file layouts NEEDS_HUMAN (LG-INT-PAY-10) |
| Payouts to providers per period, net of commission | Prisma `Payout` (status SENT or KIORLY_RECORDED) | BUILT as a record only; **no disbursement rail** (see gap G3) |
| Signed, expiring, amount-locked, single-use pay links; QR encodes the link | `PayLink`, `PayLinkIssue`, `@kiorex/pay-contract` `links.ts` | BUILT, concurrency tested |
| Routing by market, organisation preference and success rate | `PayOrgProviderPref`, `pay-contract` `routing.ts`, `PAY_ROUTING_POLICY` | BUILT; deposit checkout still uses the older candidate list (gap G10) |
| Payment fraud scorer (shadow and flag modes only, no blocking) | `PayFraudAssessment`, `pay-contract` `fraud.ts` | BUILT |
| Matching of incoming bank lines to payments and Clinic invoices, finance review queue | `PayMatchSignal`, `pay-contract` `matching.ts` | BUILT |
| Finance and ops endpoints and pages | `pay/pay-finance.controller.ts`, `pay-ops.controller.ts`; ops `/pay-ops` | BUILT |
| Patient checkout and wallet in the Kiorex mobile app | `apps/mobile/app/checkout/[id].tsx`, `(tabs)/(more)/wallet/*` | BUILT |

### 2.2 Commissions, settlement and payouts (marketplace take), kiorex-platform

| Capability | Evidence | Maturity |
|---|---|---|
| Commission claims mirrored from the Clinic, per-market defaults, per-organisation overrides with reason and maker-checker, rate snapshots | `commissions/*`, Prisma `CommissionClaim`, `CommissionPolicy`, `CommissionRatePolicy`, `CommissionOrgRateLink` | BUILT, LOCAL_TESTED |
| Collection modes: net from payout, auto-charge saved method, invoice and collect; dunning; idempotent runs; reconciliation; CREDIT_DUE on reversal | `commission-collect*.ts`, `CommissionRun`, `CommissionAttempt`, `CommissionSavedMethod` | BUILT; **real saved-method charging NOT wired, fails closed** (LG-COM-4) |
| Cash, cash-transfer and online tenders netted in settlement | `commission-tender.ts`, `CommissionClaim.tender*` | BUILT |
| Bilingual partner statements and PDF, export audit | `commission-partner-statement.*`, `bilingual-pdf.ts`, `CommissionExportAudit` | BUILT |
| Pharmacy and Lab marketplace fee kept at order release | `PaymentIntent.purpose` PHARMACY / LAB; LG-COM-10 | BUILT |
| Recommended defaults Clinic 3 %, Pharmacy 2 %, Lab 3 % as editable seeds | `Docs/COMMISSION_DEFAULTS.md`, `commission-defaults.ts` | BUILT; values NEEDS_HUMAN |

### 2.3 Kiorly products

| Product | What exists | Evidence | Maturity |
|---|---|---|---|
| **Clinic (and Nurse edition)** | SaaS billing: invoices, `PaymentGateway` interface (card session, tokenize, chargeToken, pay links, refunds, webhooks) with Paymob, Fawry, InstaPay, bank and HTTP-PSP gateways, bridged to `@kiorex/pay-contract` | `apps/api/src/billing-platform/*`, `payment-gateways/*`, `pay-contract-bridge.ts` | BUILT, mock mode |
| | Subscriptions: trial, renewal, proration, dunning (idempotent), seat billing, access guard | `apps/api/src/subscriptions/*` (E33, score 80) | BUILT, LOCAL_TESTED |
| | Patient billing and invoices (E29), front-desk collections, pay links, matching, deposit routing through pay-contract | `apps/api/src/billing/*`, `invoices/*`, `billing/pay/*`, `appointments/deposit-routing.ts` | BUILT |
| | Credits and wallet, usage bundles | `apps/api/src/credits/*` | BUILT |
| | Egypt ETA e-receipts | only the feature flag `eta_receipts` (migration `20261116200000_tenant_feature_flags`) and a text reference | **UNSUPPORTED (ADR-011)** (corrected 3 Dec; originally NOT_BUILT) |
| | Gate D money checks (desk payment idempotency, nine ledger rules) | workspace `e2e/test/xp/xp-98-gate-d-clinic.xp.ts` | LOCAL_TESTED |
| **Pharmacy** | POS (cash, shifts, held carts, sales, receipts, promotions), customer credit and pay-by-link, payer claims, supplier order links | `apps/api/src/modules/pos/*`, `providers/payment-provider.ts`, `providers/host/payer-claims.service.ts` | BUILT |
| | Vendor wire code is the shared package | `providers/vendors/paymob.ts`, `fawry.ts` re-export `@kiorex/pay-contract/psp-vendors` | BUILT |
| | Subscription charge port: mock by default, real mode throws `LG-SUB-5` | `subscription/billing.port.ts` | **real NOT_BUILT** by design |
| | Gate D suite | kiorly-pharmacy `067ae44` | LOCAL_TESTED |
| **Lab** | Billing, finance, aging, bank reconciliation, refund idempotency, append-only ledger (DB triggers), pay links, price approval, supplier order links | `apps/api/src/modules/business/*`, migrations `20261120091859_m6b_append_only_ledgers`, `20270420090000_bank_reconciliation`, `20270421090000_refund_idempotency` | BUILT, Gate D `3e66f2a` |
| | Subscription charge port (same as Pharmacy) | `subscription/billing.port.ts` | real NOT_BUILT |
| **Radiology** | Charges, voids, payments, refunds on an append-only double-entry ledger (migration 015) | kiorly-radiology `177b12c` | LOCAL_TESTED; **no PSP, no Kiorex Pay path** |
| **Dental** | Invoices, payments, refunds, voids on an append-only ledger (migration 009); staff app billing panel | `apps/dental-api/src/money.ts`; kiorly `src/modules/dental/billing.ts` | LOCAL_TESTED; **no PSP, no Kiorex Pay path** |
| **Kiorly staff app** | Dental billing panel only | `kiorly/src/modules/dental/BillingPanel.tsx` | BUILT (view) |
| **Passport (kiorex-account)** | No payment code | none | n/a |

### 2.4 Shared engines

| Package | Payment role | Evidence |
|---|---|---|
| `@kiorex/pay-contract` 0.2.0 | Neutral adapter, event and status types; Paymob and Fawry wire formats (`psp-vendors`); bank IPN; wallet config; matching; links; routing; fraud; rollups; money and CSV | `kiorex-pay-contract/src/*`, 34 tests |
| `@kiorex/contracts` | Payment, commission and settlement events and fixtures | `events/`, `fixtures/commission-v1.13` |
| `@kiorex/engines` | Outbox, inbox, audit chain, flag gate used by payment events | `kiorex-engines` |
| Market registry | EG (EGP), SA (SAR), AE (AED) profiles with minor units and time zones; live only by flag | `kiorex-platform/apps/api/src/market/market-registry.ts` |

Version drift: platform and Clinic vendor `kiorex-pay-contract-0.1.0.tgz`, Pharmacy and Lab `0.2.0`, Radiology none.

## 3. Security, compliance and tenant isolation

| Control | Evidence | Status |
|---|---|---|
| Card data never touches Kiorex (hosted checkout, PSP tokens only, no PAN fields) | `PspCapabilities.hostedCheckout`; `PaymentIntent` stores hashed fingerprint, brand, last4 | BUILT. Target PCI scope SAQ-A; **no SAQ-A attestation pack yet** |
| Webhook signatures (Paymob HMAC-SHA512, Fawry, Stripe, HMAC for neutral PSPs), replay window, event dedupe | `psp.vendors.ts`, `PspSettings.webhookToleranceSec` | BUILT |
| Secrets by reference, never in code, config or logs | `PSP_SECRETS`, `SECRET_REF_PATTERN` | BUILT on AWS Secrets Manager; **no Huawei CSMS/KMS binding for Egypt** |
| Real mode needs two people | `INTEGRATION_MODES` maker-checker, `mode-guard.ts` | BUILT |
| Ledger integrity | Platform: balanced at commit by deferred trigger. Lab, Radiology, Dental: UPDATE/DELETE refused by DB triggers | Platform ledger is **not yet append-only at the database** (gap G16) |
| Tenant isolation | Org-scoped queries; Gate D "no shared postings across organisations" (Lab); Clinic E04 scope tests | LOCAL_TESTED |
| Finance roles and audited exports | `finance` role (platform), `FINANCE_OFFICER` (Clinic); `CommissionExportAudit` | BUILT; role dashboards in progress (3 Dec) |
| Fraud | Shadow scorer, no automatic blocking | BUILT; calibration NEEDS_HUMAN (LG-INT-PAY-17) |
| Funds flow and licensing | Design principle: licensed partners process and settle; Kiorly never holds funds | **NEEDS_HUMAN**: counsel and CBE review (LG-INT-PAY-19, LG-COM-3) |

## 4. Environment configuration and secrets

- Per-PSP settings resolve code defaults, then environment, then `PspSetting` row for all markets, then row for the market. Operators change them without a deploy (`psp-config.ts`).
- Sandbox or live is a per-PSP `mode`; a sandbox payment is never reconciled against a live report (`PaymentIntent.pspMode`).
- Fees ship as `null`; the system books the vendor-reported fee or 0 and writes an audit row (LG-INT-PAY-3).
- kx-test runs on AWS (eu-central-1) with Secrets Manager. The Egypt production environment is planned on Huawei Cloud and is not built.
- CI deploys products; there is no CI job that runs vendor sandbox contract tests (no credentials exist).

## 5. Payment journeys across the platform

| # | Journey | Product | Status |
|---|---|---|---|
| J1 | Patient pays a booking deposit at checkout (card or wallet) | Kiorex web and app | BUILT, mock PSP |
| J2 | Deposit released to the clinic after the visit, or forfeited on no-show, or held for review | Kiorex Pay | BUILT |
| J3 | Patient refund to card or to Kiorex credit | Kiorex Pay | BUILT |
| J4 | Pharmacy order paid through Kiorex, fee kept at release | Kiorex + Pharmacy | BUILT |
| J5 | Lab order paid through Kiorex, fee kept at release | Kiorex + Lab | BUILT |
| J6 | Imaging booking paid through Kiorex | Kiorex + Radiology | **NOT_BUILT** (Radiology charges are local) |
| J7 | Dental treatment paid online | Dental | **NOT_BUILT** (local only) |
| J8 | Nurse home visit deposit and surcharge | Kiorex + Clinic (Nurse) | BUILT; amount NEEDS_HUMAN |
| J9 | Front-desk collection at the clinic (cash, card terminal, InstaPay, link, QR) | Clinic | BUILT for cash, link and matching; **card terminal NOT_BUILT** (design note only) |
| J10 | Pharmacy POS sale (cash, card, split, credit) | Pharmacy | BUILT; card through terminal NOT_BUILT |
| J11 | Customer credit paid by link | Pharmacy, Lab | BUILT, mock |
| J12 | Kiorly SaaS subscription: trial, renewal, proration, dunning | Clinic, Pharmacy, Lab | BUILT; **real recurring charge NOT_BUILT** (LG-SUB-5) |
| J13 | Commission collection: netted from payout, saved-method charge, or invoice | Kiorex + products | BUILT; saved-method real charge NOT_BUILT |
| J14 | Provider payout to bank | Kiorex Pay | Record BUILT; **bank disbursement NOT_BUILT** |
| J15 | Corporate sponsor and rewards tenders | Kiorex Pay | BUILT; posting decision NEEDS_HUMAN |
| J16 | Chargeback received and resolved | Kiorex Pay | BUILT for card gateway events and settlement lines |
| J17 | Settlement file import and daily reconciliation | Kiorex Pay, Lab | BUILT |
| J18 | Tax receipt or e-invoice to the tax authority | all | **UNSUPPORTED (ADR-011)** (corrected 3 Dec; originally NOT_BUILT) |
| J19 | Insurance payer claim | Pharmacy | BUILT (provider host, fixture) |

## 6. Gap analysis

Priority: P0 blocks sandbox integration or Egypt go-live by configuration; P1 needed for Egypt at scale; P2 for Saudi Arabia, UAE and later.

| ID | Gap | Why it matters | Priority |
|---|---|---|---|
| G1 | Four adapter interfaces (`PspAdapter`, Clinic `PaymentGateway`, product `PaymentProvider`, `BillingChargePort`) | Each new PSP must be wired up to four times; credentials and modes are configured in four places | P0 |
| G2 | Three Paymob wire implementations (platform `common/providers/vendors/paymob.ts`, Clinic `paymob.gateway.ts`, pay-contract `psp-vendors/paymob.ts`) | A vendor change has to be fixed three times; drift risk on signatures | P0 |
| G3 | No payout or disbursement rail; `Payout` is a record | Bank payout is a manual step today; no payout file, no bank API port, no payout confirmation webhook | P0 |
| G4 | No saved-method (token) charge in real mode: commissions (LG-COM-4) and subscriptions (LG-SUB-5) | Recurring SaaS revenue and commission auto-collection cannot go live by configuration | P0 |
| G5 | Radiology and Dental have no online payment path | J6 and J7 missing; imaging bookings through Kiorex cannot be prepaid | P0 |
| G6 | ~~Egypt ETA e-receipt (B2C) and e-invoice (B2B) not built~~ **Not a gap: UNSUPPORTED by founder decision ADR-011** (corrected 3 Dec 2026; the audit originally missed ADR-011) | Healthcare providers handle their own tax | n/a |
| G7 | `pay-contract` version drift (0.1.0 vs 0.2.0), Radiology not using it | Shared fixes don't reach every product | P0 |
| G8 | Paymob and Fawry dispute notices unknown | Chargebacks arrive only through settlement files or ops entry | P1 |
| G9 | Capture at booking confirmation not wired (manual capture exists) | Authorise-then-capture flows need ops action | P1 |
| G10 | Booking deposit checkout does not use unified routing | Per-organisation and success-rate routing skipped on the main flow | P1 |
| G11 | No card-terminal (POS) adapter | Clinic front desk and Pharmacy POS card payments are manual | P1 |
| G12 | Apple Pay and Google Pay not configured through any PSP | Expected in the Gulf, common in Egypt for iOS users | P1 (Egypt), P0 (KSA, UAE) |
| G13 | No vendor QR adapter (InstaPay, Meeza QR) | QR is only a link QR | P1 |
| G14 | No sandbox contract-test suite in CI | Real sandbox runs can't be repeated automatically when credentials arrive | P0 |
| G15 | No Huawei Cloud secrets and KMS binding | Egypt production secrets would have nowhere to live | P0 (Egypt prod) |
| G16 | Platform ledger accepts UPDATE and DELETE at the database | Products already refuse them; the marketplace ledger should too | P1 |
| G17 | PCI DSS SAQ-A evidence pack absent | Acquirers ask for it at onboarding | P1 |
| G18 | No Saudi rails: mada, Apple Pay, a Saudi acquirer (for example HyperPay, Checkout.com, Moyasar, PayTabs or Tap), SADAD | Saudi launch | P2 |
| G19 | No UAE rails: a UAE acquirer (for example Network International, Checkout.com, Telr or Tap), Apple Pay | UAE launch | P2 |
| G20 | ~~No ZATCA Fatoora (KSA) or UAE FTA e-invoicing~~ **Not a gap: UNSUPPORTED by founder decision ADR-011** (corrected 3 Dec 2026) | Providers handle their own tax in every market | n/a |
| G21 | No BNPL (valU in Egypt; Tabby, Tamara in the Gulf) | Common for higher-value dental and imaging | P2 |
| G22 | Arabic PDF missing on the Kiorex side | Statements and receipts in Arabic | P2 |
| G23 | Marketplace split settlement (sub-merchant or PSP-managed split) not modelled | May be required by counsel instead of Kiorex collecting and paying out | Depends on counsel (LG-INT-PAY-19) |

Not gaps (already done, do not rebuild): PSP contract, layered config, secrets by reference, real-mode guard, ledger, refunds, disputes model, settlement import, reconciliation, links, routing, fraud shadow mode, commissions, subscriptions lifecycle, Gate D suites in every product.

## 7. Target architecture

```mermaid
flowchart LR
  subgraph Channels
    KW[Kiorex web and app]
    CL[Clinic and Nurse]
    PH[Pharmacy POS]
    LB[Lab]
    RD[Radiology and Dental]
    OPS[Ops and finance console]
  end
  subgraph KP[Kiorly Pay gateway in kiorex-platform]
    API[Pay API and signed product API]
    ORCH[Orchestrator: intents, capture, refund, dispute]
    ROUTE[Routing: market, org, success, cost]
    LEDGER[(Double-entry ledger)]
    COMM[Commissions and settlement]
    PAYOUT[Payout engine]
    RECON[Settlement import and reconciliation]
    TAX[Tax document service]
    FRAUD[Fraud shadow scorer]
  end
  subgraph Ports[@kiorex/pay-contract ports]
    P1[Acceptance PSP port]
    P2[Saved-method port]
    P3[Payout port]
    P4[E-invoice port]
    P5[Terminal port]
  end
  subgraph Vendors[Licensed partners, sandbox or live by config]
    EG[Paymob, Fawry, InstaPay, bank IPN]
    GULF[KSA and UAE acquirers, mada, Apple Pay]
    BANK[Bank payout API or file]
    ETA[Egypt ETA, ZATCA, UAE FTA]
  end
  KW --> API
  CL --> API
  PH --> API
  LB --> API
  RD --> API
  OPS --> API
  API --> ORCH --> ROUTE --> P1 --> EG
  P1 --> GULF
  ORCH --> LEDGER
  ORCH --> FRAUD
  COMM --> LEDGER
  COMM --> P2
  PAYOUT --> P3 --> BANK
  RECON --> LEDGER
  TAX --> P4 --> ETA
  CL --> P5
  PH --> P5
```

Principle kept from PAY-01: licensed partners process and settle; Kiorly never holds funds in the design. The gateway is orchestration, routing, ledger, matching and reporting.

## 8. Dependency map

```mermaid
flowchart TB
  PAY[E30 Kiorly Pay]
  PAY --> LED[E31 Financial ledger]
  PAY --> REC[E32 Reconciliation and settlement]
  PAY --> ORD[E25 Commerce order and booking]
  PAY --> PRC[E24 Pricing]
  PAY --> INV[E29 Billing and invoicing]
  PAY --> SUB[E33 Subscription]
  PAY --> ID[Passport identity: patient sub, org, finance roles]
  PAY --> MSG[MessagingHub: links, receipts, dunning]
  PAY --> FLAG[Flags and INTEGRATION_MODES maker-checker]
  PAY --> MKT[Market registry: currency, minor units, time zone]
  PAY --> EVT[Outbox and inbox events to products]
  PAY --> AUD[Audit chain]
  PAY --> CON[Consent]
  COMM[Commissions] --> PAY
  COMM --> CLINIC[Clinic charges and disputes]
  SUB --> PAY
  INV --> TAXS[Tax document service, new]
```

## 9. Implementation plan

The objective is to finish every sandbox integration before company registration, so production becomes credentials, approvals and flags.

**Phase A: converge (no vendor accounts needed), 2 to 3 weeks**
1. Make `@kiorex/pay-contract` the single source of every vendor wire format; delete the platform and Clinic Paymob copies by re-exporting, as Pharmacy and Lab already do. Pin every repo to one version.
2. Add the missing ports to pay-contract: saved-method (tokenise, charge, detach), payout (instruct, status, webhook), e-invoice (submit, status, cancel), terminal (from the PAY-01 design note). Interfaces and fixtures only.
3. Turn the Clinic `PaymentGateway` and the product `PaymentProvider` and `BillingChargePort` into thin clients of the Kiorly Pay gateway over the signed product API, keeping their mock modes. Real mode always goes through one place.
4. Connect Radiology and Dental to Kiorex Pay (charge intent, link, refund, release, ledger mirror) behind flags.
5. Make the platform ledger append-only at the database; wire the deposit checkout to unified routing; wire capture at booking confirmation.

**Phase B: Egypt sandbox completeness, 3 to 4 weeks, in parallel once A1 lands**
1. Sandbox contract-test suite in CI: every adapter runs recorded fixtures by default and the live sandbox when its secret reference resolves. Failing closed stays.
2. Paymob saved-card tokens for subscriptions and commissions; Fawry and InstaPay as non-recurring rails.
3. Apple Pay and Google Pay through Paymob (configuration of integration ids, no new adapter).
4. Payout port with two adapters: a bank-agnostic payout file (CSV the bank uploads) and a generic bank API adapter; confirmation by bank statement through the existing IPN and matching.
5. ~~Egypt ETA e-receipt and e-invoice adapter~~ Excluded by ADR-011 (corrected 3 Dec 2026).
6. InstaPay or Meeza QR through the acquirer's QR API where offered.
7. Huawei Cloud CSMS and KMS secret binding beside AWS, chosen by environment.
8. SAQ-A evidence pack and payment runbooks per vendor.

**Phase C: Egypt go-live by configuration (after registration)**
Founder and finance: merchant accounts, keys into secret references, fee values, refund windows, settlement layouts, payout bank (ETA registration and signer removed: ADR-011). Counsel and CBE: funds flow and licensing. Then `INTEGRATION_MODES` real approval per PSP, Gate D closure with the real sandbox run, market flag on.

**Phase D: Saudi Arabia**
Choose one acquirer with mada, Apple Pay and SADAD; add its adapter to pay-contract; ZATCA Fatoora phase 2 adapter on the e-invoice port; SAMA-compliant funds flow by counsel; data residency for payment records.

**Phase E: UAE and later markets**
One UAE acquirer, Apple Pay, FTA e-invoicing when mandated, CBUAE review. Every further market is a market profile, a PSP setting row, an adapter if the rail is new, and a tax adapter.

## 10. Prioritised backlog

| ID | Item | Phase | Priority | Size | Depends on |
|---|---|---|---|---|---|
| PAY-B01 | Single vendor wire source: re-export Paymob, Fawry, Stripe from pay-contract in platform and Clinic; one pinned version everywhere | A | P0 | M | none |
| PAY-B02 | Saved-method port and Paymob token adapter (fixture), used by commissions and subscriptions | A, B | P0 | M | B01 |
| PAY-B03 | Products call the Kiorly Pay gateway for real mode (Clinic gateway, Pharmacy and Lab provider and charge ports become clients) | A | P0 | L | B01 |
| PAY-B04 | Radiology and Dental on Kiorex Pay (intent, link, refund, release, ledger mirror) | A | P0 | M | B03 |
| PAY-B05 | Payout port: payout file and bank API adapters, confirmation by matching | A, B | P0 | M | B01 |
| PAY-B06 | Sandbox contract-test suite in CI, live sandbox when secrets resolve | B | P0 | M | B01 |
| PAY-B07 | ~~Egypt ETA e-receipt and e-invoice adapter against pre-production~~ Excluded by ADR-011 (corrected 3 Dec 2026) | - | - | - | - |
| PAY-B08 | Huawei Cloud secret and KMS binding | B | P0 | S | infra |
| PAY-B09 | Platform ledger append-only at the database | A | P1 | S | none |
| PAY-B10 | Capture at booking confirmation; deposit checkout on unified routing | A | P1 | S | none |
| PAY-B11 | Apple Pay and Google Pay through Paymob configuration | B | P1 | S | B06 |
| PAY-B12 | Terminal port and first terminal adapter (vendor to choose) | B | P1 | M | vendor choice |
| PAY-B13 | Vendor QR (InstaPay, Meeza) where the acquirer exposes an API | B | P1 | S | vendor docs |
| PAY-B14 | Dispute notices for Paymob and Fawry once their format is known | C | P1 | S | vendor answer |
| PAY-B15 | SAQ-A evidence pack and per-vendor runbooks | B | P1 | S | none |
| PAY-B16 | Arabic PDFs on the Kiorex side | B | P2 | S | none |
| PAY-B17 | Saudi acquirer, mada, Apple Pay, SADAD adapters | D | P2 | L | market decision |
| PAY-B18 | ~~ZATCA Fatoora adapter on the e-invoice port~~ Excluded by ADR-011 (corrected 3 Dec 2026) | - | - | - | - |
| PAY-B19 | UAE acquirer and FTA e-invoicing | E | P2 | L | market decision |
| PAY-B20 | BNPL adapters (valU, Tabby, Tamara) | D, E | P2 | M | commercial |
| PAY-B21 | Marketplace split settlement model, if counsel requires it | C | depends | L | LG-INT-PAY-19 |

## 11. Needs a human before production (existing launch-guide rows)

LG-INT-PAY-1 accounts and keys; -2 real-mode approval; -3 fees; -4 refund windows; -5 capture policy; -6 dispute notices; -7 chargeback liability; -8 3DS policy; -9 corporate tender; -10 settlement files; -11 ledger posting of sponsored and corporate parts; -12 card fingerprint; -14 bank IPN spec; -15 wallet integration ids; -16 QR APIs; -17 fraud calibration; -18 matching authority; -19 funds-flow and licensing review. LG-COM-1 to -14 commission defaults, modes, saved-method charging, dunning, VAT on commission invoices. LG-SUB-5 real subscription charging. Gate D stays open until a real PSP sandbox run passes and counsel approves the funds flow (founder decision, 3 Dec 2026).
