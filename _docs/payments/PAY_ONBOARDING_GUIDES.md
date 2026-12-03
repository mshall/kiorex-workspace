# Kiorly Pay onboarding guides: provider, country, merchant

Mandate section 42, items 21 to 23, and section 31. Part of the set indexed in [`README.md`](README.md). These guides are for engineers, finance and AI agents. Commercial and regulatory prerequisites for each provider are in [`FOUNDER_CHECKLIST.md`](FOUNDER_CHECKLIST.md).

## 1. Provider onboarding (item 21)

**The engineering guide is `kiorex-pay-contract/docs/PROVIDER_ONBOARDING.md` (version 1.2.0).** It is the single source for the adapter work, and this section does not repeat it. It covers:
- the scaffold (`npx kiorly-pay-scaffold`);
- the four files (`wire.ts`, `adapter.ts`, `manifest.ts`, `contract.test.ts`) and the capability ports;
- failure classes;
- secret references;
- the contract kit and webhook simulator;
- moving the wire format into `/psp-vendors`;
- the certification checklist and troubleshooting.

This section adds the orchestration-core and control-plane steps (from `WS2_ORCHESTRATION_CORE.md` section 6).

```mermaid
flowchart LR
  A[Official docs and sandbox access<br/>no unofficial APIs] --> B[Scaffold adapter<br/>pay-contract ports]
  B --> C[Manifest: declared and unsupported capabilities, credentials by name]
  C --> D[Contract kit FIXTURE_TESTED<br/>webhook simulator]
  D --> E["registerAdapter({adapter, version}, factory)<br/>in orchestration/adapters/"]
  E --> F[Deploy orchestration core]
  F --> G[Secrets as references<br/>secret:/kiorex/env/purpose]
  G --> H["Control-plane version:<br/>provider, account (REGISTERED, CONFIGURED), capability layers"]
  H --> I[Sandbox run: SANDBOX_PENDING to SANDBOX_VERIFIED<br/>with the dated contract report]
  I --> J[Certification and commercial approval<br/>CERTIFIED, APPROVED, maker-checker]
  J --> K[INTEGRATION_MODES real-mode approval<br/>two people, LIVE only]
  K --> L[Routing rule, canary first: ACTIVE]
```

Steps in the platform:

1. Write one adapter file under `apps/api/src/pay/orchestration/adapters/<provider>.ts`. It calls `registerAdapter({ adapter, version }, factory)`, and the orchestrator imports it once. Examples: `kashier.ts` (FIXTURE_TESTED) and the `synthetic` adapter (SIMULATED).
2. Add the provider's credential purposes to the secret catalogue (`pay/psp-config.ts` `PSP_SECRETS`, or per-account `secretRefs` in the control plane). Use names only. WS4's IaC module `payment_secrets` creates one container per purpose.
3. In the ops console or the control-plane API (`/api/v1/admin/payments/control-plane`), propose a version that adds the provider, its account, the merchant links and a routing rule. Run the dry run first: it simulates routing over recent payments. A different super admin approves the version.
4. Move the account through the lifecycle (`PAY_STATE_MACHINES_AND_FLOWS.md` section 2). Attach the sandbox contract report before SANDBOX_VERIFIED. Never mark SANDBOX_VERIFIED without a real sandbox interaction.
5. For LIVE, a second approval of INTEGRATION_MODES for the adapter key is also needed. Pilot and production refuse real mode without a bound secret store.

**What adding a provider must not touch** (scenario A, FIXTURE_TESTED): Kiorex, vertical products, the ledger schema, booking and orders.

**Rollback, disable, drain, retire:** use a control-plane version or the kill switch (one person turns it on, a second lifts it). History stays serviceable (scenarios C and I).

## 2. Country onboarding (item 22)

A country with an existing provider and existing capabilities is configuration only (scenario D, FIXTURE_TESTED). Country-specific code is needed only for a genuinely new rail, regulation or semantics.

```mermaid
flowchart TB
  M[Market registry entry: country, currency, minor units, time zone<br/>market/market-registry.ts, live only by flag] --> P[Country payment profile in PAY_CONTROL_PLANE:<br/>currencies, default and settlement currencies, methods,<br/>time zone, legal entities, refund window,<br/>platformLegalEntityId, data residency, local acquiring]
  P --> LE[Legal entity: name, nameAr, country,<br/>taxRegistrationRef, commissionInvoiceTax]
  LE --> PA[Provider accounts for the country:<br/>environment, lifecycle, currencies, operating models, secret refs]
  PA --> R[Routing rules and locked restrictions for the country]
  R --> AP[Approvals: maker-checker version, certification, INTEGRATION_MODES for LIVE]
  AP --> FL[Market flag on: founder decision]
```

Checklist:
1. **Market registry.** Check that the market exists with its currency and ISO 4217 exponent. Three-decimal currencies (KWD, BHD, OMR, JOD) and zero-decimal currencies are supported by the money code.
2. **Country payment profile.** Add it to the control plane. The validator requires `platformLegalEntityId` to name a known legal entity of the same country.
3. **Legal entity.** Add the legal name in both languages and the tax registration reference. Add a VAT line only when finance has decided it. No tax-authority integration in any market (ADR-011).
4. **Provider accounts.** Add one per legal entity and provider. Credentials go in by reference. Fees are configuration, and `null` means unknown: cost routing then never claims the account is cheaper.
5. **Locked restrictions.** Set the regulatory restrictions at country scope (for example, methods that are not allowed). Narrower overrides cannot loosen them.
6. **Data residency.** The profile can state where data must stay. For Egypt production, Huawei Cloud (Egypt) is planned and its region is UNVERIFIED (WS4).
7. **Approval and go-live.** Approve the version (maker-checker). Turn the market flag on only by founder decision.

What still needs code for a new country: a new rail with no adapter (mada, SADAD, a local bank IPN layout), a new tax rule (none: ADR-011), or a new regulatory semantic. SA and AE have market profiles but no payment rails (G18, G19).

## 3. Merchant onboarding (item 23)

A merchant is a provider organisation (clinic, pharmacy or lab) as a payee. One tenant can have several merchants, and one merchant can have several provider accounts.

```mermaid
stateDiagram-v2
  [*] --> ONBOARDING
  ONBOARDING --> ACTIVE: at least one APPROVED provider onboarding
  ACTIVE --> SUSPENDED
  SUSPENDED --> ACTIVE
  ACTIVE --> CLOSED
  SUSPENDED --> CLOSED
  CLOSED --> [*]
```

Fields of a merchant in `PAY_CONTROL_PLANE` (`orchestration/types.ts` `Merchant`):
- **Identity:** `tenantRef`, `product`, `country`, `legalEntityId`, `operatingModel` (STANDALONE, MARKETPLACE, SAAS).
- **KYB:** `kybStatus` is one of NOT_STARTED, PROVIDER_MANAGED_PENDING, APPROVED, REJECTED. Provider-managed KYB is preferred.
- **Risk:** `riskClass`.
- **Accounts:** `accounts[]`. Each links a provider account, with the provider's merchant reference, a status and the allowed methods.
- **Onboarding, by reference only:**
  - `businessRegistrationRef`, `commercialAgreementRef`, `feeScheduleRef`, `commissionAgreementRef`: document references in the form `kind:id`.
  - `settlementBeneficiaryRef`: `ben_...`, never an account number.
  - `providerOnboarding[]`: per provider account, a state of NOT_STARTED, SUBMITTED, PROVIDER_REVIEW, APPROVED or REJECTED.

The validator refuses an ACTIVE merchant without an APPROVED provider onboarding.

Steps:
1. **Create the merchant** in a control-plane draft, with status ONBOARDING and the operating model:
   - standalone: the clinic's own provider account (ownership MERCHANT);
   - marketplace: Kiorex marketplace with commission;
   - SaaS: Kiorly billing.
2. **Start provider onboarding** at the provider: the provider's own KYB flow, with documents kept by the provider or in the document store. Record only the references and states. Never copy identity documents or KYC data into the control plane.
3. **Record the commercial references:** fee schedule, commercial agreement, and commission agreement (marketplace only).
4. **Record the settlement beneficiary** by reference. Bank details stay with the payout rail's beneficiary store. Payouts need maker-checker approval.
5. **Approve and activate.** A different super admin approves the version. The merchant turns ACTIVE once a provider onboarding is APPROVED.

Isolation: credentials, transactions, reports and settlements are kept separate per merchant and provider account (scenario E, FIXTURE_TESTED). A product sees only its own organisation's payments (`MERCHANT_SCOPE` 403).
