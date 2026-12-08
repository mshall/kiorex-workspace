# Kiorly Pay external dependency register

Mandate section 42 item 34. Part of the set indexed in [`README.md`](README.md). Everything listed here is outside engineering's control. Engineering has built up to the boundary of each dependency (fixtures, simulators, fail-closed defaults). The founder's actions, grouped by when they are needed, are in [`FOUNDER_CHECKLIST.md`](FOUNDER_CHECKLIST.md). Status as of 4 December 2026. Workstreams add rows here as they find new dependencies.

Who acts on each row (Holder column):

| Holder | Who |
|---|---|
| Founder | Founder |
| Finance | Finance |
| Counsel | Legal counsel |
| Provider | The payment provider's support or onboarding team |
| Acquirer/QSA | The acquirer or a PCI QSA |
| Cloud | The cloud provider's documentation or support |
| Adviser | A licensed tax adviser |

| ID | Dependency | Holder | Blocks | Built so far | Status |
|---|---|---|---|---|---|
| D01 | Company registration in Egypt | Founder | Every production provider account; Kiorex's legal entity in the control plane | Legal entity model, `platformLegalEntityId` | OPEN |
| D02 | Paymob sandbox account and keys (LG-INT-PAY-1) | Founder, Provider | SANDBOX_VERIFIED for Paymob; Gate D | Wire code, manifest, contract kit (FIXTURE_TESTED) | BLOCKED_EXTERNAL |
| D03 | FawryPay staging account, merchant code, secure key | Founder, Provider | Fawry sandbox run | as D02 | BLOCKED_EXTERNAL |
| D04 | Kashier test merchant account, Payment API Key and Secret Key | Founder, Provider | Second Egypt provider sandbox (mandate section 25) | `orchestration/adapters/kashier.ts` (FIXTURE_TESTED, documentation test vector) | BLOCKED_EXTERNAL |
| D05 | Geidea developer access | Founder, Provider | Any Geidea adapter | nothing (no adapter without official access) | OPEN |
| D06 | Stripe account in a country Stripe supports | Founder, Provider | Stripe for AE, GB, US | Wire code and manifest (FIXTURE_TESTED) | OPEN; Egypt is not a Stripe country (stripe.com/global, checked 4 Dec), so this needs a UAE, GB or US entity |
| D07 | Real-mode approval per adapter key (LG-INT-PAY-2) | Founder plus a second super admin | Any LIVE payment | `INTEGRATION_MODES` maker-checker | OPEN (by design) |
| D08 | Fees per provider account (LG-INT-PAY-3) | Finance | Fee booking, COST routing | `cost` null = unknown, never claimed cheaper | NEEDS_HUMAN |
| D09 | Refund windows, capture policy, 3DS policy (LG-INT-PAY-4, -5, -8) | Finance, Provider | Production configuration | config fields, no shipped value | NEEDS_HUMAN |
| D10 | Paymob and Fawry dispute notice formats (LG-INT-PAY-6), chargeback liability (-7) | Provider, Counsel | G8 automatic intake | manual intake, dispute state machine | BLOCKED_EXTERNAL |
| D11 | Settlement file layouts (LG-INT-PAY-10) | Provider | Automatic settlement import per provider | configurable import mapping | BLOCKED_EXTERNAL |
| D12 | Ledger treatment of sponsored and corporate parts (LG-INT-PAY-11) | Finance | Posting rules for those tenders | postings behind the `REWARD_RULES.postToPayLedger` flag | NEEDS_HUMAN |
| D13 | Bank IPN and payout file specification, payout bank (LG-INT-PAY-14) | Founder, Provider (bank) | G3 real payout rail; IPN matching layout | payout-file rail SIMULATED; IPN parser FIXTURE_TESTED | BLOCKED_EXTERNAL |
| D14 | Wallet integration ids (LG-INT-PAY-15); Apple Pay and Google Pay enablement | Provider | G12 | method catalogue, `WalletPort` | BLOCKED_EXTERNAL |
| D15 | Vendor QR APIs (LG-INT-PAY-16): InstaPay, Meeza | Provider | G13 | `QrPort`, link QR | BLOCKED_EXTERNAL |
| D16 | Fraud calibration (LG-INT-PAY-17) | Finance | Any automatic fraud decision | shadow scorer only | NEEDS_HUMAN |
| D17 | Funds flow and licensing review: marketplace, aggregation, sub-merchants, payouts, stored value (LG-INT-PAY-19, LG-COM-3) | Counsel, CBE | Gate D, G23 split settlement, production payouts | operating models apart in the ledger; MARKETPLACE_SPLIT cannot be production-approved | BLOCKED_EXTERNAL |
| D18 | Provider token API for saved-card and recurring charges (G4, LG-SUB-5) | Provider | Real subscription and commission charges | charge orchestration SIMULATED | BLOCKED_EXTERNAL |
| D19 | Terminal vendor documentation and device (G11) | Provider | POS card payments | `TerminalPort` SIMULATED | BLOCKED_EXTERNAL |
| D20 | BNPL provider access: valU, Tabby, Tamara (G21) | Provider, commercial | BNPL | `BnplPort` SIMULATED | BLOCKED_EXTERNAL |
| D21 | Gulf acquirer and local methods, mada and SADAD (G18, G19) | Founder, Provider | SA and AE payments | country profiles, method catalogue | OPEN (market decision) |
| D22 | Merchant model per country and the SAQ or ROC requirement in writing (G17) | Founder, Acquirer/QSA | PCI attestation | readiness pack `PAY_PCI_READINESS.md` | BLOCKED_EXTERNAL |
| D23 | Provider Attestations of Compliance (AOCs) | Provider | PCI evidence | listed in the PCI pack | OPEN |
| D24 | Huawei Cloud Egypt region; DEW, CSMS and KMS availability; CSMS endpoint host; IAM action and event names (G15) | Founder, Cloud | Egypt production secrets | engines secretStore (FIXTURE_TESTED), IaC validated | BLOCKED_EXTERNAL |
| D25 | Applying `payment_secrets` IaC (paid) and putting values in | Founder | Any non-local secret | module validated, never applied | OPEN |
| D26 | RPO 15 min and RTO 4 h approval; named alert owners | Founder | Operations sign-off | `PAY_DR_RUNBOOK.md`, alert rules | NEEDS_HUMAN |
| D27 | ASV scanning contract, if the SAQ requires scans | Founder | PCI | none | OPEN |
| D28 | Commission defaults, modes, dunning, VAT on commission invoices (LG-COM-1 to -14) | Founder, Finance | Live commission collection; VAT line on invoices | editable seeds; VAT from the control plane (WS3) | NEEDS_HUMAN |
| D29 | Kiorex legal names (EN, AR) and tax registration | Founder | Issuer on commission invoices | control-plane `legalEntities` | NEEDS_HUMAN |
| D30 | Optional adviser question on Kiorex's own B2B invoices (`EGYPT_TAX_DOCUMENT_SCOPE.md` question 8) | Adviser | none in engineering (ADR-011: no tax-authority integration) | n/a | OPTIONAL |
| D31 | FD-R05: Kiorex marketplace imaging payment (Radiology model B) | Founder | Imaging paid through the Kiorex marketplace | Merchant=facility confirmed 8 Dec; charge model F1/F2/F3 still open (`FD-R05_IMAGING_PAYMENT.md`) | NEEDS_HUMAN (charge model) |
| D32 | Kiorly-edition Control Center access for `kiorly_finance` | Founder | Holders: platform **Super admin, Founder, Co-Founders** (8 Dec 2026) | role matrix (`PAY_CONTROL_ROLES`), WS6 panels | DECIDED — eng may wire RBAC; no live Pay |
| D33 | Per-organisation Pay setup: STANDALONE merchant per organisation, the Kiorly SaaS merchant, product keys (`kiorly-clinic`, `kiorly-pharmacy`, `kiorly-lab`, Radiology, Dental), product callback URLs and secret references | Ops (maker-checker), Founder approval | Turning any product flag on for a real organisation | control plane, product API, signed callbacks (SIMULATED) | NEEDS_HUMAN |
| D34 | Paymob native mobile SDK documentation (`mobile_sdk_init` action) | Provider | In-app native card entry | app falls back to another method safely | BLOCKED_EXTERNAL |

Gate D stays open until D02 or D03 (a real sandbox run) and D17 (counsel) are closed: founder decision, 3 Dec 2026.
