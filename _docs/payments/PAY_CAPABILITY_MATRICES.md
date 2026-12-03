# Kiorly Pay capability matrices: products, providers, countries

Mandate section 42, items 8 to 10. Part of the set indexed in [`README.md`](README.md). Status as of 4 December 2026 (refreshed after WS5 and WS6 landed).

**Labels:**

| Label | Meaning |
|---|---|
| VERIFIED_IMPLEMENTED | Verified against a real database or code path, with mock providers |
| FIXTURE_TESTED | Tested against documentation-derived fixtures |
| SIMULATED | Runs only against the synthetic provider |
| BLOCKED_EXTERNAL | Waits on an account, document or approval outside engineering |
| NOT_IMPLEMENTED | Not built |
| UNSUPPORTED | Excluded by decision |

No row is SANDBOX_VERIFIED: no provider has been called.

## 1. Product capability matrix (item 8)

How each product takes money, and whether it goes through the unified product API. WS5 moved every product onto the product API on 4 Dec, behind flags that default to off; with the flag off each product keeps its previous path.

| Product | Online checkout | Deposits | Refunds | Pay links, QR | Front desk, cash | Card terminal (POS) | Subscriptions, recurring charge | Saved methods | Settlement and payouts | On product API |
|---|---|---|---|---|---|---|---|---|---|---|
| Kiorex web and app (marketplace) | VERIFIED_IMPLEMENTED (mock PSP) | VERIFIED_IMPLEMENTED; G9 capture on confirm and G10 routing FIXTURE_TESTED (flags off) | VERIFIED_IMPLEMENTED | VERIFIED_IMPLEMENTED | n/a | n/a | n/a | SIMULATED (G4) | Payouts SIMULATED (G3); settlement import VERIFIED_IMPLEMENTED | It is the core |
| Kiorly Clinic, Nurse edition | SaaS checkout through the product API (SIMULATED joint run) | Deposit routing through pay-contract | Through Kiorly Pay, maker-checker, capped (SIMULATED) | Clinic pay links as product API intents (SIMULATED) | VERIFIED_IMPLEMENTED (local) | NOT_IMPLEMENTED (G11) | Saved-method MIT SIMULATED; real mode keeps legacy charge (G4) | Product API saved methods (SIMULATED) | Via Kiorex payouts | Yes, flag `clinic.kiorly_pay_gateway` off |
| Kiorly Pharmacy | Till card and wallet through the product API; customer-credit pay links (SIMULATED) | n/a | Through Kiorly Pay, settled by signed event (SIMULATED) | Product API payment links (SIMULATED) | POS cash, shifts (local) | NOT_IMPLEMENTED (G11) | Saved-method MIT, fake API only (FIXTURE_TESTED) | Product API saved methods | Marketplace orders via Kiorex (fee at release) | Yes, flag `pharmacy.kiorly_pay` off |
| Kiorly Lab | Pay links through the product API (SIMULATED) | n/a | Through Kiorly Pay (SIMULATED) | Product API (SIMULATED) | VERIFIED_IMPLEMENTED (local); bank reconciliation | NOT_IMPLEMENTED | Saved-method MIT SIMULATED (joint run) | Product API saved methods | Marketplace orders via Kiorex | Yes, flag `lab.kiorly_pay` off |
| Kiorly Radiology | Deposit or full payment as a pay link (SIMULATED, G5) | SIMULATED | Through Kiorly Pay, partial (SIMULATED) | SIMULATED | Local ledger (charges, payments, voids) | NOT_IMPLEMENTED | n/a | n/a | Marketplace imaging payment waits for FD-R05 | Yes, flag `radiology.kiorly_pay` off |
| Kiorly Dental | Full, partial and instalment payments (SIMULATED, G5); patient app pays open invoices (FIXTURE_TESTED) | n/a | Through Kiorly Pay (SIMULATED) | 72-hour Kiorly Pay link (SIMULATED) | Local ledger (invoices, payments) | NOT_IMPLEMENTED | n/a | n/a | n/a | Yes, flag `dental.kiorly_pay` off |
| Commissions (Kiorex) | n/a | n/a | Reversal on refund | n/a | Cash visits netted | n/a | n/a | Collection by saved method SIMULATED | Netting from payouts VERIFIED_IMPLEMENTED; split settlement BLOCKED_EXTERNAL (G23) | Inside the core |
| Tax authority documents | UNSUPPORTED (ADR-011) | | | | | | | | | |

Evidence for the product rows: tracker WS5 log, and the cross-product run `xp-2026-12-03T22-14-40-076Z` (xp-21 to xp-25, 17/17, SIMULATED).

The Kiorly staff app shows the Dental billing panel only. Passport (kiorex-account) has no payment code. Patient saved methods are owned by the Passport subject and need an active Passport grant (kiorex-platform `c8d4e576`).

## 2. Provider capability matrix (item 9)

Sources:
- the vendor manifests in `kiorex-pay-contract/src/psp-vendors/manifests.ts` (1.2.0);
- the Kashier adapter in `kiorex-platform/apps/api/src/pay/orchestration/adapters/kashier.ts`;
- the platform's legacy adapters in `pay/psp.vendors.ts` and `psp-http.ts`.

Mark values: ✔ means declared and tested against documentation fixtures (FIXTURE_TESTED); "verify" means declared but marked NEEDS_VERIFY until the first sandbox run; ✘ means declared unsupported, with a reason in the manifest. Each "verify" note gives the item to check on that run.

| Capability | Paymob Accept | FawryPay | Kashier | Stripe | InstaPay / neutral HTTP PSP | Bank IPN file | Card gateway (neutral) | `kxref` / synthetic |
|---|---|---|---|---|---|---|---|---|
| Hosted checkout | ✔ (Intention API, SAQ-A page) | ✔ (plugin charge request) | ✔ (payment sessions) | ✔ (Checkout Sessions) | ✔ | n/a | ✔ | ✔ |
| Webhook signature | ✔ HMAC-SHA512; `merchant_order_id` unsigned, never trusted | ✔ SHA-256 `messageSignature` | ✔ HMAC-SHA256 over sorted `signatureKeys` (doc test vector) | ✔ `Stripe-Signature`, 300 s tolerance | ✔ HMAC | ✔ HMAC on file delivery | ✔ HMAC | ✔ |
| Status inquiry | ✔ | ✔ | ✘ (response fields beyond `sessionUrl` unverified) | ✔ | FIXTURE_TESTED | n/a | ✔ | ✔ |
| Refund | ✔ | ✔ | verify (order-id mapping) | ✔ (Idempotency-Key) | FIXTURE_TESTED | n/a | ✔ | ✔ |
| Capture, void (auth then capture) | verify (auth integrations) | ✘ | ✘ | ✔ | ✘ | n/a | ✔ | ✔ |
| Saved-method token charge | ✘ | verify (CIT only, signature order) | ✘ | ✘ | ✘ | n/a | ✘ | ✔ |
| Disputes | ✘ (notice format BLOCKED_EXTERNAL, LG-INT-PAY-6) | ✘ (same) | ✘ | ✘ (parsed from webhooks; evidence API not wired) | ✘ | n/a | events only | ✔ |
| Payouts | ✘ | ✘ | ✘ | ✘ | ✘ | Payout-file rail SIMULATED; bank layout BLOCKED_EXTERNAL (LG-INT-PAY-14) | ✘ | ✔ |
| Settlement report | dashboard export (layout BLOCKED_EXTERNAL) | dashboard export | NOT_IMPLEMENTED | `balance_transactions` API | n/a | n/a | n/a | ✔ |
| Marketplace split | ✘ (G23, counsel) | ✘ | ✘ | ✘ | ✘ | ✘ | ✘ | ✔ (synthetic only) |
| Countries, currencies declared | EG, EGP | EG, EGP | EG, EGP | AE, GB, US; AED, GBP, USD, EUR | EG, EGP | EG, EGP | configurable | any |
| Credentials (names only) | `PAYMOB_SECRET_KEY`, `PAYMOB_PUBLIC_KEY`, `PAYMOB_HMAC_SECRET`, config `PAYMOB_INTEGRATION_IDS` | `FAWRY_SECURE_KEY`, config `FAWRY_MERCHANT_CODE` | `KASHIER_MERCHANT_ID`, `KASHIER_PAYMENT_API_KEY`, `KASHIER_SECRET_KEY` | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | `INSTAPAY_API_KEY`, `INSTAPAY_WEBHOOK_SECRET` | `BANK_IPN_WEBHOOK_SECRET` | `CARDGW_API_KEY`, `CARDGW_WEBHOOK_SECRET` | none |
| Evidence | FIXTURE_TESTED | FIXTURE_TESTED | FIXTURE_TESTED; sandbox BLOCKED_EXTERNAL | FIXTURE_TESTED | FIXTURE_TESTED | FIXTURE_TESTED | FIXTURE_TESTED | SIMULATED |

Not integrated, and why:

| Provider or method | Gap | Status |
|---|---|---|
| Geidea | | no official access yet; mandate section 25 lists it for preparation only |
| POS terminals | G11 | NOT_IMPLEMENTED |
| Apple Pay, Google Pay | G12 | NOT_IMPLEMENTED; no integration id anywhere |
| Vendor QR | G13 | NOT_IMPLEMENTED |
| BNPL | G21 | NOT_IMPLEMENTED |
| Gulf acquirers and local methods (mada, SADAD) | G18, G19 | NOT_IMPLEMENTED |

Official API access is required before any adapter is written (`kiorex-pay-contract/docs/PROVIDER_ONBOARDING.md` section 0).

## 3. Country capability matrix (item 10)

| Country | Market profile | Currency (exponent) | Providers with adapters | Methods available (by adapter) | Legal entity and issuer | Tax documents | Payment status |
|---|---|---|---|---|---|---|---|
| Egypt (EG) | `market-registry.ts`; payment country profile in the control plane | EGP (2) | Paymob, FawryPay, Kashier, InstaPay/HTTP PSP, bank IPN, card gateway | card, wallets (Paymob integration ids), cash reference (Fawry), bank transfer and IPN | Control-plane legal entity with `platformLegalEntityId`; values NEEDS_HUMAN | VAT line and registration on Kiorex documents; no tax authority (ADR-011) | All FIXTURE_TESTED; sandbox BLOCKED_EXTERNAL (accounts) |
| Saudi Arabia (SA) | profile exists, live only by flag | SAR (2) | none | none (mada, SADAD not integrated, G19) | not configured | no ZATCA (ADR-011) | NOT_IMPLEMENTED (G18) |
| United Arab Emirates (AE) | profile exists, live only by flag | AED (2) | Stripe (manifest declares AE; Stripe does not serve Egyptian entities, stripe.com/global checked 4 Dec) | card through Stripe | not configured | no FTA (ADR-011) | FIXTURE_TESTED only |
| Synthetic test country (scenario D) | added by configuration in the scenario test | any | `kxref` | all | synthetic | n/a | SIMULATED |

Adding a country with an existing provider is configuration only. That means a country profile, a legal entity, a merchant account, credentials as references, a routing rule and approvals. This is scenario D, FIXTURE_TESTED. Three-decimal currencies (KWD, BHD, OMR, JOD) are supported by the money code in pay-contract and the platform, but no market profile uses them yet.
