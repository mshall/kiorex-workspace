# Kiorly Pay founder checklist

Mandate section 43. Part of the set indexed in [`README.md`](README.md). One consolidated list of what only the founder (with finance, counsel or a provider) can do.

**Sources.** Facts are from official provider and regulator pages only, checked on 4 December 2026. Brought up to date on 4 December 2026 after all workstreams finished (D31-D34 added). Each fact carries a label:

| Label | Meaning |
|---|---|
| OFFICIAL-CONFIRMED | The page was read |
| OFFICIAL-UNCLEAR | Official, but seen only in part, or ambiguous |
| NOT-FOUND | No official statement was found; **ask the provider and do not assume** |

Several official sites refused automated reading and need a person to open them in a browser: paymob.com sign-up pages, docs.paymob.com, fawry.com business pages, developer.fawrystaging.com, cbe.org.eg and ipn.eg. Nothing here was signed up for or submitted.

**Rules.**
- Never send a secret in chat, email or a ticket.
- Put every value only into the secret container named below, using the cloud console or the runbook [`PAY_SECRET_ROTATION_RUNBOOK.md`](PAY_SECRET_ROTATION_RUNBOOK.md).
- Engineering references secrets by name only.

## 1. Where every secret goes

Containers follow the form `secret:/kiorex/<env>/<purpose>`, where `<env>` is `test`, `pilot` or `prod`. They are created by `infra/tofu/modules/payment_secrets` (not yet applied). For Egypt, the store is Huawei Cloud CSMS; elsewhere, AWS Secrets Manager. Full catalogue: [`PAY_SANDBOX_AND_ACTIVATION.md`](PAY_SANDBOX_AND_ACTIVATION.md) section 2.

| Provider | Value from the provider (name as the provider calls it) | Container purpose |
|---|---|---|
| Paymob | secret key, public key, HMAC secret, integration IDs | `paymob-secret-key`, `paymob-public-key`, `paymob-hmac-secret`, `paymob-integration-ids` |
| FawryPay | merchant code, secure key | `fawry-merchant-code`, `fawry-secure-key` |
| Kashier | Merchant ID, Payment API Key, Secret Key (one pair per mode, test and live) | per-account `secretRefs` in the Pay control plane (runtime names `KASHIER_MERCHANT_ID`, `KASHIER_PAYMENT_API_KEY`, `KASHIER_SECRET_KEY`) |
| Geidea | Public Key, API Password | no adapter yet (no container until one is written) |
| Stripe | secret key, webhook signing secret | `stripe-secret-key`, `stripe-webhook-secret` (non-Egypt entity only, see 2.5) |
| InstaPay, bank | API key, webhook secret, IPN secret | `instapay-api-key`, `instapay-webhook-secret`, `bank-ipn-webhook-secret` |
| Kiorex own | fingerprint pepper, pay-link secret (generated, not from a provider) | `payment-fingerprint-pepper`, `pay-link-secret` |

Webhook URL to give each provider: `https://<api host>/api/v1/pay/webhooks/<psp>`, where `<psp>` is `paymob`, `fawry`, `stripe`, `instapay`, `card`, `bank_ipn` or `kiorex_pay`. Kashier uses the URL set on its account (`KASHIER_WEBHOOK_URL`).

## 2. Per provider

### 2.1 Paymob (Egypt; first candidate, mandate section 25)

| Item | Fact | Label and source |
|---|---|---|
| Registration URL, account types | Not readable (403); marketplace or sub-merchant type not found | NOT-FOUND, ask Paymob |
| Go-live path | 9 steps, all required: Account Creation, Paperwork Validation, Contract Finalization, Risk Approvals, Integration Cycle, Test & Validation, Technical Approval, Live Credentials, Going Live | OFFICIAL-CONFIRMED, [integration checklist](https://developers.paymob.com/paymob-docs/getting-started/integration-checklist) (updated 14 Jul 2026) |
| Sandbox | Test cards (Mastercard, Visa) and a test wallet, used with test integration IDs | OFFICIAL-CONFIRMED, [test credentials](https://developers.paymob.com/paymob-docs/need-help/setup-guides/test-credentials) (1 Jun 2026) |
| Test and live hosts | One regional base URL; keys and integration IDs decide the mode | OFFICIAL-UNCLEAR |
| Credentials | Integration IDs and the HMAC secret are confirmed; the exact names of API, secret and public keys were not readable | OFFICIAL-CONFIRMED (IDs, HMAC); OFFICIAL-UNCLEAR (key names) |
| Webhook signature | HMAC-SHA512 over the sorted callback fields, compared with the `hmac` parameter | OFFICIAL-CONFIRMED, [HMAC transaction callback](https://developers.paymob.com/paymob-docs/developers/webhook-callbacks-and-hmac/hmac/hmac-transaction-callback) |
| Where callback URLs are set | not found | NOT-FOUND, ask Paymob |
| KYC documents | "Paperwork Validation" step; no list found | OFFICIAL-UNCLEAR, ask Paymob |
| Agreements | Signed commercial terms and risk approval are required steps | OFFICIAL-CONFIRMED (checklist) |
| Settlement | not found | NOT-FOUND, ask Paymob |
| Marketplace, split | not found | NOT-FOUND, ask Paymob |

### 2.2 FawryPay (Egypt)

The developer site could not be fetched. Every item needs a direct contact.

| Item | Fact | Label and source |
|---|---|---|
| Contact | Business page and contact page exist; sign-up is a lead form | OFFICIAL-CONFIRMED, [fawry.com/business](https://www.fawry.com/business/), [contact](https://www.fawry.com/contact-us/) |
| Sandbox | Docs on developer.fawrystaging.com, staging host atfawry.fawrystaging.com | OFFICIAL-UNCLEAR |
| Credentials | Merchant code issued by FawryPay at setup; requests signed with SHA-256 using the secure key | OFFICIAL-UNCLEAR |
| Webhooks, KYC, agreements, settlement, go-live, marketplace | not found | NOT-FOUND, ask FawryPay |

### 2.3 Kashier (Egypt; second provider, adapter FIXTURE_TESTED)

| Item | Fact | Label and source |
|---|---|---|
| Registration | Sign-up at [merchant.kashier.io/signup](https://merchant.kashier.io/signup); platform onboarding exists for marketplaces | OFFICIAL-CONFIRMED, [developers.kashier.io](https://developers.kashier.io/), [marketplace page](https://kashier.io/en/growth-solutions/market-place) |
| Sandbox | Every account starts in test mode; test hosts `test-api.kashier.io`, `test-fep.kashier.io`; the test card's expiry date decides the result | OFFICIAL-CONFIRMED, [testing](https://developers.kashier.io/docs/get-started/testing) |
| Credentials | Payment API Key and Secret Key per mode, from Dashboard > Integrations; prefixes `ksk_test_`, `ksk_live_`; per-key permissions and IP allow-list; account ids `ACC-...` | OFFICIAL-CONFIRMED |
| Webhooks | Dashboard webhook module (name, URL, mode, events) or per payment `serverWebhook`; header `x-kashier-signature`, HMAC-SHA256 hex keyed with the **Payment API Key** | OFFICIAL-CONFIRMED, [webhooks](https://developers.kashier.io/docs/webhooks); matches the adapter |
| KYC | Commercial register and tax card; licensed professionals such as doctors may apply without them; usually live in 24 to 48 hours | OFFICIAL-CONFIRMED, [onboarding](https://www.kashier.io/features/onboarding) |
| Regulatory statement | The site states it is licensed and regulated by the Central Bank of Egypt | OFFICIAL-CONFIRMED (provider's own statement) |
| Settlement | Next working day standard; same-day, instant, custom; fee breakdown per settlement; bank details confirmed by Sales; live mode only | OFFICIAL-CONFIRMED, [settlements](https://www.kashier.io/settlements) |
| Go-live | 11 steps, including account activation by Kashier, live keys, live hosts `api.kashier.io` and `fep.kashier.io`, a separate live webhook, capabilities enabled by the account manager, and one small live payment plus refund per method | OFFICIAL-CONFIRMED, [going live](https://developers.kashier.io/docs/get-started/going-live) |
| Payouts | Payouts API with the Transfers permission | OFFICIAL-CONFIRMED, [payouts](https://developers.kashier.io/docs/payouts) |
| Marketplace split | No split-payment API; marketplace payout models are a Sales topic | OFFICIAL-UNCLEAR |

### 2.4 Geidea (Egypt; no adapter)

| Item | Fact | Label and source |
|---|---|---|
| Registration | Test account through the Egypt merchant portal | OFFICIAL-CONFIRMED, [merchant portal](https://www.merchant.geidea.net/eg/merchant-portal), [overview](https://docs.geidea.net/docs/overview) |
| Sandbox | Test cards with expected response codes; the hosted page needs a merchant public key from Geidea | OFFICIAL-CONFIRMED, [test cards](https://docs.geidea.net/docs/test-cards) |
| Credentials | Public Key and API Password, from the onboarding email or Payment Gateway > Gateway Settings | OFFICIAL-CONFIRMED, [prerequisites](https://docs.geidea.net/docs/pre-requisites) |
| Callback signature | SHA-256, Base64, over listed fields with the API Password; HMAC not stated | OFFICIAL-UNCLEAR, [callbacks](https://docs.geidea.net/docs/sample-callback-responses) |
| Go-live | Five steps (test account, test payment, handle result, check portal, go live); the Direct API needs PCI DSS compliance | OFFICIAL-CONFIRMED (overview) |
| Egypt hosts, KYC, agreements, settlement, split | not found | NOT-FOUND, ask Geidea |

### 2.5 Stripe

Egypt is not on Stripe's list of supported countries; in the region only the UAE has direct sign-up ([stripe.com/global](https://stripe.com/global), OFFICIAL-CONFIRMED). An Egyptian entity cannot open a Stripe account. The Stripe adapter is only for a future UAE, GB or US entity.

### 2.6 InstaPay and banks

ipn.eg could not be read. The merchant path, APIs and operator are NOT-FOUND. The bank IPN file specification and the payout bank are needed from the chosen bank (D13).

### 2.7 Central Bank of Egypt (licensing)

The pages were located but could not be opened. Each needs a person to read it, with counsel.

| Item | URL | Label |
|---|---|---|
| PSOs and PSPs Licensing Rules (under Law 194/2020) | [rules page](https://www.cbe.org.eg/en/payment-systems-and-services/payment-systems-and-services-oversight/psos-and-psps-licensing-rules) | OFFICIAL-UNCLEAR |
| Rules for licensing and registration of payment system operators and payment service providers (PDF) | [PDF](https://www.cbe.org.eg/-/media/project/cbe/page-content/rich-text/payment-system/payment-systems-and-services-oversight/rules-for-licensing-and-registration-of-payment-system-operators.pdf) | OFFICIAL-UNCLEAR |
| News, 19 Jun 2025: licensing rules issued, with a grace period for existing institutions | [news](https://www.cbe.org.eg/en/news-publications/news/2025/06/19/08/20/psos-and-psps-licensing-rules) | OFFICIAL-UNCLEAR |
| Technical payment aggregators and payment facilitators regulations (PDF; the bank approves sub-merchants; caps to be checked) | [PDF](https://www.cbe.org.eg/-/media/project/cbe/listing/circulars/payments-regulations/technical-payment-aggregators-payment-facilitators-regulations_en_pos.pdf) | OFFICIAL-UNCLEAR |
| News, 1 Sep 2025: governance and fit-and-proper rules | [news](https://www.cbe.org.eg/en/news-publications/news/2025/09/01/13/10/payment-system-operators-and-payment-service-providers) | OFFICIAL-UNCLEAR |

Relevance: any model where Kiorex collects for providers or splits payments may fall under these rules. Counsel decides (D17, G23). Until then, the direct merchant settlement model applies.

## 3. Actions, grouped (mandate section 43)

### A. Before company registration
1. Open the Kashier test account ([sign-up](https://merchant.kashier.io/signup); every account starts in test mode). Put the test Payment API Key and Secret Key into the `test` store only. This unblocks the second-provider sandbox run (D04).
2. Open the Geidea test account through the Egypt merchant portal, if Geidea is wanted (D05).
3. Ask Paymob and FawryPay for sandbox access and the missing facts in 2.1 and 2.2: sign-up URL, account types (including marketplace or sub-merchant), callback setup, KYC list, settlement terms (D02, D03).
4. Decide the merchant model per country (who is merchant of record) and the operating models to launch. This feeds counsel and PCI (D17, D22).
5. Approve RPO 15 minutes and RTO 4 hours, and name the alert owners (D26).
6. Verify the Huawei Cloud Egypt region, the DEW/CSMS/KMS availability, the CSMS endpoint host, and the IAM action and event names (D24).
7. Decide FD-R05: whether imaging is paid through the Kiorex marketplace (Radiology model B). Until then only the radiology centre's own payments (model A) exist (D31).
8. ~~Decide whether Kiorly finance staff (`kiorly_finance`) get Control Center access (D32).~~ **Decided 8 Dec 2026:** holders = platform Super admin, Founder, Co-Founders. Eng may wire RBAC; no live Pay.

### B. Needs provider support
1. Paymob and FawryPay: dispute notice formats and chargeback liability (D10); settlement file layouts (D11).
2. Wallet integration IDs; Apple Pay and Google Pay enablement (D14). Vendor QR APIs for InstaPay and Meeza (D15).
3. A token API for saved-card and recurring charges (D18). Terminal documentation and a device, if POS is wanted (D19). BNPL access (D20).
4. Kashier: which capabilities the account manager must enable; marketplace payout models.
5. Provider Attestations of Compliance (D23).
6. Paymob: written confirmation that Quick Payments (Apple Pay, Google Pay) integration ids are sent in the intention like other ids, and the native mobile SDK documentation (D14, D34).

### C. Needs company registration
1. Production merchant accounts. For Paymob, follow the nine steps in 2.1. For Kashier, the commercial register and tax card. Doctors as licensed professionals may apply without them, which applies to clinics, not to Kiorex.
2. Kiorex legal entity data in the Pay control plane: legal name in English and Arabic, tax registration, and whether commission invoices carry VAT (D29, D28).
3. The payout bank and its IPN and payout file specification (D13).
4. Apply the `payment_secrets` IaC (paid) and put production values in the `prod` store (D25).

### D. Needs legal or regulatory approval
1. Counsel and CBE: the funds flow, aggregation, sub-merchants, payouts and stored value, reading the CBE pages in 2.7 (D17). **Gate D stays open until this is approved and a real sandbox run passes.**
2. The SAQ or ROC requirement from the acquirer or a QSA, in writing; an ASV contract if scans are required (D22, D27).
3. Optional: a tax adviser's view on Kiorex's own B2B commission invoices (D30). No tax-authority integration (ADR-011).

### E. Immediately before production
1. Fees, refund windows, capture policy and 3-D Secure policy per provider account (D08, D09). Fraud calibration (D16).
2. Commission defaults, modes and dunning (D28). Treatment of sponsored and corporate parts (D12).
3. The provider's own production certification: Paymob's Technical Approval, and Kashier's live smoke payment and refund per method.
4. Pay control plane: the LIVE provider account and the capability layers through `productionApproved`, approved by maker-checker. Then the `INTEGRATION_MODES` real-mode approval by two people (D07).
5. Per organisation, through the control plane with a second approver: its merchant, the Kiorly SaaS merchant, the product key, the product callback URL and its secret reference (D33). No product flag goes on for an organisation before this.
6. Smoke test: one small real payment and its refund on an internal merchant, reconciled. Then a canary routing rule. Then the market flag, then the product flag for one canary organisation.

Full engineering steps are in [`PAY_SANDBOX_AND_ACTIVATION.md`](PAY_SANDBOX_AND_ACTIVATION.md) section 4. The dependency details are in [`PAY_EXTERNAL_DEPENDENCIES.md`](PAY_EXTERNAL_DEPENDENCIES.md).
