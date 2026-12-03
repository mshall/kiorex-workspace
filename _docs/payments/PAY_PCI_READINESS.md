# Kiorly Pay: PCI DSS readiness pack (G17)

Owner: WS4. Written 3 Dec 2026. Standard: PCI DSS v4.0.1 and the PCI SSC Self-Assessment Questionnaires (SAQs) current at that date. **This is a readiness pack, not an assessment or an attestation.** Only an acquirer (for merchants), a card brand, or a Qualified Security Assessor (QSA) decides the validation route. Before relying on the SAQ text below, confirm it against the current documents on the PCI SSC document library.

## 1. Why we do not assume SAQ A

SAQ A is the lightest questionnaire. It fits a **merchant** that fully outsources card capture to a PCI DSS compliant third party, where the payment page and all its elements come entirely from that third party. Two facts about Kiorly Pay can move it off SAQ A:

1. **Who is the merchant?** Kiorly Pay is a platform that takes payments for clinics, pharmacies, labs and imaging centres. If each organisation holds its own provider account (merchant-specific accounts, mandate section 17, scenario E) and Kiorex runs the checkout for them, Kiorex may be a **third-party service provider** to those merchants, because its systems can affect the security of their card payments (for example by controlling the redirect). Service providers do not use merchant SAQs. The only self-assessment for service providers is **SAQ D for Service Providers**, and above the brands' service-provider thresholds a **Report on Compliance by a QSA** is required. If instead Kiorex is the merchant of record and pays organisations out afterwards, it is a merchant, but that is also a funds-flow model counsel and the Central Bank of Egypt must clear (mandate 27; LG-INT-PAY-19). The operating models (mandate 18) can differ by country and by product, so the answer may differ too.
2. **How is the payment page delivered?** Web checkout today uses a full-page redirect (`window.location.assign(checkoutUrl)` in `apps/web/src/pages/CheckoutPage.tsx`). The mobile app opens the provider page in the system browser sheet (`expo-web-browser` in `apps/mobile/src/hooks/useHostedPay.ts`). Neither puts card fields on a Kiorex page, which is the SAQ A pattern. Embedded fields, a direct post, or a Kiorex script on the payment page (for example an embedded "pixel" or elements SDK) would point to **SAQ A-EP**. Card-present terminals (G11) bring **SAQ B, B-IP or P2PE**, depending on the device and the solution. Staff keying card numbers by phone (MOTO) would bring further scope; that is not allowed (policy, section 6).

Some flows are outside card scope: InstaPay, Fawry reference codes, bank transfer and bank IPN involve no card data. Wallets (Apple Pay, Google Pay, G12) need checking per integration.

## 2. Scope today

```mermaid
sequenceDiagram
  autonumber
  participant P as Patient browser / app
  participant W as Kiorex web (redirecting page)
  participant A as Kiorex API (pay)
  participant H as Provider hosted page
  participant V as Provider API
  P->>W: choose "Pay deposit"
  W->>A: POST create checkout (JWT; amount from server)
  A->>V: create session (secret from secret store; amount, currency, opaque id, return URLs)
  V-->>A: session id, hosted page URL
  A-->>W: checkoutUrl
  W->>P: full-page redirect to checkoutUrl
  P->>H: card number, expiry, CVV (provider domain only)
  H->>V: authorise
  V-->>A: signed webhook (status, masked card facts)
  H-->>P: redirect back to Kiorex return URL (no card data)
  P->>W: return page shows status from A
```

| System | In scope? | Why |
|---|---|---|
| Provider hosted page and API | Provider's own PCI DSS scope | Card data is captured and processed there. Kiorex needs each provider's current Attestation of Compliance (AOC). |
| Kiorex web pages that create the redirect, and the API that returns the checkout URL | **Yes, as systems that can affect the security of the transaction** | If compromised, they could send a patient to a fake page. In SAQ A the eligibility criteria and the requirements for these pages apply. |
| Webhook endpoint and pay database | Connected; no card data | They hold masked card facts only (brand, last 4, peppered fingerprint) and must never receive PAN. |
| Secret store and payment keys | Supporting | They protect provider credentials. A compromise would allow fraudulent refunds or payouts, but would not expose card data. |
| Products (Clinic, Pharmacy, Lab, Radiology, Dental) | Out, if they only call the Kiorly Pay API | Products must not embed provider SDKs or hold provider credentials (G1, G2; scenario J and the arch-fitness scans). |
| Staff support tooling | Out, by policy | Never collect card numbers in chat, tickets, e-mail or screenshots. |

## 3. Evidence we can already produce

| Evidence | Where | Status |
|---|---|---|
| No PAN or CVV field in any schema or API | `kiorex-platform` Prisma schema, pay DTOs; grep evidence to attach | BUILT; produce the grep report at submission |
| Hosted checkout only, by redirect | Section 2 files | BUILT |
| Webhook signature verification and replay window | `psp.vendors.ts`, `PspSettings.webhookToleranceSec`, tests `pay-real-psp.int.spec.ts` | FIXTURE_TESTED |
| Secrets by reference, encrypted with a dedicated key, cloud-neutral | `@kiorex/engines` `secretStore`, `infra/tofu/modules/payment_secrets` | FIXTURE_TESTED, IaC validated, not applied |
| Two-person control on real mode | `mode-guard.ts`, `INTEGRATION_MODES` | BUILT |
| Audit trail (hash chain) | engines `auditChain` (E48) | BUILT |
| Threat model, incident response, rotation, DR | this folder | Written |
| Monitoring and alerting definitions | `platform/observability/payments` | Defined, not deployed |
| Secret and code scanning | `platform/ops/results/gitleaks-*.json`, `semgrep.json` | Run once; CI schedule pending |

## 4. Gaps to close before a card payment goes live

1. **Decide the merchant model with counsel and the acquirer** (merchant of record, or service provider to merchant-specific accounts). It decides the SAQ type. Founder, counsel.
2. **Redirecting-page hardening:** a Content-Security-Policy on the web app; Subresource Integrity on third-party scripts; an inventory of every script on the pages that start checkout, with a reason for each; a server-side allow-list of provider checkout hosts so the API never returns another host. WS2, WS5.
3. **Script and change detection** on those pages (a periodic integrity check of the deployed bundle, with an alert on unexpected change). Whether SAQ A requires it depends on the SAQ A eligibility text in force; it is good practice either way. WS4 follow-up.
4. **Provider AOCs on file** for every card provider (Paymob, Stripe, and the card gateway acquirer), renewed every year. Founder.
5. **Staff policy and training:** no card data by phone, chat or e-mail; incident reporting. Founder.
6. **Access control evidence:** MFA for every console that can change payment configuration or the checkout pages (cloud, CI/CD, DNS, CDN, provider dashboards); a quarterly access review. Founder, WS6.
7. **Vulnerability management:** scheduled dependency, secret and code scanning on the pay paths; quarterly external scans by an Approved Scanning Vendor (ASV) where the SAQ requires them. WS4 follow-up, founder for the ASV contract.
8. **Ledger immutability, durable webhook inbox, attempts outside transactions.** These are not PCI items, but an assessor will ask about integrity. WS2 P0.
9. **Incident response test:** one tabletop exercise using `PAY_INCIDENT_RUNBOOK.md` before go-live. Founder, WS4.

## 5. What an acquirer or QSA will ask (prepare the answers)

| Question | Prepared answer or owner |
|---|---|
| Are you a merchant, a payment facilitator, or a service provider? Who is the merchant of record per country? | Open: counsel and acquirer (section 1) |
| Annual card transaction volume per brand and channel | Founder, from the business plan; no live volume yet |
| Do you store, process or transmit cardholder data? | No PAN or CVV. Masked card facts only, from provider responses. |
| How is the payment page delivered? Any iframe or JavaScript from you on it? | Full redirect (web) and system browser (app); no Kiorex code on the provider page |
| Which third-party service providers touch card data, and their AOCs? | Paymob, Stripe, the card gateway; AOCs to collect |
| Data flow and network diagrams | Section 2 and `PAY_SECURITY_ARCHITECTURE.md` |
| Who can change the checkout pages, and how is a change detected? | CI/CD with review; detection is gap 3 |
| How are provider credentials stored and rotated? | `PAY_SECRET_ROTATION_RUNBOOK.md` |
| MFA on administrative access? | Gap 6 evidence |
| Incident response plan, including card compromise notification to the acquirer | `PAY_INCIDENT_RUNBOOK.md` |
| Saved cards: who holds the token, and can you charge without the customer present? | Provider-held tokens only. Merchant-initiated charges fail closed today (G4). |
| Terminals in clinics: whose device, P2PE listed? | Not built (G11); decide per acquirer |
| Data residency for Egypt | Huawei Cloud Egypt (to verify), payment data in-region |

## 6. Policies to adopt (short form, founder to approve)

- Card data is entered only on provider-hosted pages or approved terminals. Nobody at Kiorex asks for, types or stores a card number or CVV.
- If card data is received by mistake (chat, e-mail, screenshot), delete it, record the incident and notify the security owner. Do not forward it.
- Provider credentials live only in the cloud secret store (`PAY_SECRET_ROTATION_RUNBOOK.md`).
- Changes to checkout pages and payment configuration go through review, and maker-checker where money is involved.

## 7. Next steps and owners

| Step | Owner | Blocked by |
|---|---|---|
| Merchant model decision per country | Founder, counsel | Funds-flow review (LG-INT-PAY-19) |
| Ask the acquirer for the validation requirement and SAQ type in writing | Founder | Merchant model |
| Collect provider AOCs | Founder | Provider contracts |
| Redirect allow-list, CSP, script inventory | WS2, WS5 | none |
| Scanning schedule and ASV | WS4, founder | ASV contract |
| Fill the chosen SAQ with evidence links from section 3 | WS4 with founder | SAQ decision |
