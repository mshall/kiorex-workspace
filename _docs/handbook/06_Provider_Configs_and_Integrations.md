# Provider configs and integrations

*Handbook 06 of 12. Status as of 2 Dec 2026. Authoritative detail lives in `kiorex-platform/Docs/`: `CHANNEL_CONFIGURATION.md`, `CONFIGURATION_CATALOG.md`, `INTEGRATION_GO_LIVE_RUNBOOK.md`, `INTEGRATION_RUNBOOK_MESSAGING.md`, `INTEGRATION_RUNBOOK_PAYMENTS.md`, `PAYMENTS_UNIFIED_LAYER.md`. Also `../integrations/PROVIDER_GO_LIVE.md` and `../integrations/PASSPORT_ENTRY_CONTRACT.md`.*

## The idea

Every channel (payments, WhatsApp messages, WhatsApp assistant, e-mail, SMS, push) is switched from **simulated** to **real** by editing **one per-environment document** and putting secret **values** in the secret store. No code change and no different code is deployed. Every adapter is contract-tested against local fakes; **no live vendor has ever been called.**

```mermaid
stateDiagram-v2
  [*] --> Mock: default, every product and environment
  Mock --> Proposed: operator proposes real mode with secret references
  Proposed --> Approved: a different super admin approves
  Approved --> SandboxVerified: first sandbox run (pre-launch pass)
  SandboxVerified --> Real: staging first, one provider at a time
  Real --> Mock: rollback by config
  Proposed --> Mock: rejected
```

## Channel layer

```mermaid
flowchart LR
  APP["Product code"] --> PORT["Provider port<br/>(MODE=mock or real)"]
  PORT --> MOCKA["Mock adapter<br/>dev inbox, fake checkout"]
  PORT --> REALA["Real adapter<br/>HTTP, tested on local fake server"]
  CFG["Per-environment channel document"] --> PORT
  SEC["Secret store<br/>values by reference only"] --> REALA
  GATE["INTEGRATION_MODES approval<br/>second approver, fail closed"] --> PORT
```

## Provider status

| Provider family | Examples | Status | Needs (owner) |
|---|---|---|---|
| Payments | Paymob, Fawry, InstaPay, card gateway, bank IPN | BUILT, **SIMULATED** and FIXTURE_TESTED | Sandbox credentials; licensed-partner agreement; counsel on funds flow (founder, counsel) |
| WhatsApp | Meta Cloud API: interactive buttons, 24 h window, template registry | BUILT, mock | Business verification, number, system-user token, template approval (founder, Meta) |
| E-mail | SES | BUILT, mock | Domain verification and production access (founder) |
| SMS | Aggregator | BUILT, mock | Provider contract (founder) |
| Push | APNs, FCM, Expo | BUILT, mock | Firebase service account, APNs key (founder) |
| Identity | Passport (dev IdP hosted on kx-test) | BUILT | Production IdP choice; Cognito is the default direction (founder) |
| PACS and Drive | DICOMweb, Google Drive export | FIXTURE_TESTED on local Orthanc and a mock | Vendor PACS; Google OAuth client (vendor, founder) |
| Maps, AI, OCR | various | Mock | Provider selection and hosting (Huawei Egypt for OCR and speech) |

Integrations Control Center in the Ops console lists 25 integrations with their mode and problems.

## Real-mode go-live order

1. Staging first; one provider at a time. 2. Secrets into the secret store (never paste in chat). 3. Sandbox verification. 4. Second super admin approves real mode. 5. Monitor, then repeat for the next provider. Detail: `kiorex-platform/Docs/INTEGRATION_GO_LIVE_RUNBOOK.md`.

## Single communication layer (ADR-101, 2 Dec 2026)

Founder decision: the Kiorex platform **MessagingHub is the only sender** of SMS, WhatsApp, e-mail and push for every product. Clinic, Pharmacy, Lab, Radiology and Dental send a signed request (or a `CommunicationRequested` event) with a purpose, a template key and typed variables; the hub chooses channel and provider, renders, enforces consent and opt-out, and reports status back. Each provider account is configured once, in the hub. Contract: `@kiorex/contracts` 1.28.0 (`openapi/kiorex-communications.v1.openapi.json`); client: `@kiorex/engines` 0.9.0 `commsClient`. Status: contract and client BUILT and tested; hub ingress and product adoption not built yet; every flag launch-locked (OFF). Detail and per-repo briefs: `../adr/ADR-101-single-communication-layer.md`.

### Components

```mermaid
flowchart LR
  subgraph PRODUCTS["Kiorly products (each standalone)"]
    C["Clinic"] --> CO[("comms_outbox")]
    P["Pharmacy"] --> PO[("comms_outbox")]
    L["Lab"] --> LO[("comms_outbox")]
    R["Radiology and Dental"] --> RO[("comms_outbox")]
    LOCAL["In-app inbox and staff dashboard<br/>(local, safety fallback)"]
  end
  CO & PO & LO & RO --> CL["commsClient<br/>sign, retry with jitter, breaker"]
  CL -->|"signed REST<br/>POST /comms/v1/requests"| IN
  CO -.->|"CommunicationRequested<br/>(outbox event, no contact data)"| IN
  subgraph KX["Kiorex platform"]
    IN["Comms ingress<br/>product-key HMAC, idempotency"] --> RT["Routing policy<br/>purpose, consent, quiet hours,<br/>availability, cost, rate limits"]
    RT --> TPL["Template registry<br/>EN/AR, WhatsApp approval,<br/>sender profiles"]
    RT --> HUB["MessagingHub<br/>real-mode gate, suppression,<br/>per-provider failover"]
    PP["Passport OTP and platform notices"] --> RT
    HUB --> AUD["Audit E48, usage and cost"]
  end
  HUB --> WA["WhatsApp provider"] & SMS["SMS providers"] & EM["E-mail provider"] & PU["Push FCM / APNs / Expo"]
  HUB -.->|"Delivered / Failed / Read / OptOut<br/>signed callbacks"| PRODUCTS
```

### Synchronous send (OTP, confirmation)

```mermaid
sequenceDiagram
  autonumber
  participant Prod as Product
  participant Obx as comms_outbox
  participant Disp as Dispatcher (commsClient)
  participant Ing as Hub ingress
  participant Rt as Routing and MessagingHub
  participant V as Provider
  Prod->>Obx: insert request in the domain transaction (idempotency key)
  Disp->>Obx: claim due rows (lease)
  Disp->>Ing: POST /comms/v1/requests (HMAC, Idempotency-Key)
  Ing->>Ing: verify signature, nonce, org binding, schema, PHI guard
  Ing->>Rt: route (consent, suppression, chain, quiet hours)
  Ing-->>Disp: 202 ACCEPTED communicationId (or SUPPRESSED, SCHEDULED, 200 DUPLICATE)
  Disp->>Obx: mark SENT with communicationId
  Rt->>V: send on first channel
  V-->>Rt: delivery receipt (webhook)
  Rt-->>Prod: CommunicationDelivered (signed callback)
  Prod->>Obx: record delivered (inbox de-duplicates on eventId)
```

### Asynchronous send (outbox event)

```mermaid
sequenceDiagram
  autonumber
  participant Prod as Product
  participant Ob as Product event outbox
  participant Ing as Hub webhook receiver
  participant Rt as Routing and MessagingHub
  participant V as Provider
  Prod->>Ob: CommunicationRequested (ids, purpose, template key, contactRef)
  Ob->>Ing: signed event, retried until acknowledged
  Ing->>Ing: validate schema, de-duplicate on eventId
  Ing->>Prod: GET /comms/recipients/{contactRef} (signed by the hub)
  Prod-->>Ing: contact points (404 if gone or no consent)
  Ing->>Rt: same pipeline as the REST path
  Rt->>V: send
  Rt-->>Prod: CommunicationDelivered or CommunicationFailed
```

### Fallback chain (example: OTP and receipts)

```mermaid
flowchart TD
  A["Request purpose OTP<br/>chain WhatsApp then SMS"] --> B{"WhatsApp available?<br/>address, template approved,<br/>not suppressed"}
  B -->|yes| C["WhatsApp provider"]
  B -->|no| F
  C --> D{"Accepted and delivered<br/>within 30 s?"}
  D -->|yes| OK["CommunicationDelivered"]
  D -->|"provider error"| E["Next WhatsApp provider<br/>(same channel failover)"]
  E --> D2{"Delivered?"}
  D2 -->|yes| OK
  D2 -->|no| F["SMS: aggregator, then second SMS provider"]
  D -->|"no receipt"| F
  F --> G{"Delivered?"}
  G -->|yes| OK
  G -->|"no, or expired after 5 min"| X["CommunicationFailed<br/>ALL_CHANNELS_FAILED or EXPIRED"]
  R["Request purpose RECEIPT<br/>chain e-mail then WhatsApp"] --> R1["E-mail"] --> R2{"Bounced?"}
  R2 -->|no| OK
  R2 -->|"yes (suppressed for all classes)"| R3["WhatsApp"] --> OK
  M["MARKETING"] --> M1["one channel only, opt-in, never falls back"]
```

### Failure and standalone path

```mermaid
flowchart TD
  S["Domain event in a product<br/>(reminder due, result released, critical value)"] --> Q{"Purpose SAFETY_ALERT?"}
  Q -->|yes| L1["Write local in-app alert and staff dashboard flag FIRST<br/>start the product's escalation ladder"]
  L1 --> O
  Q -->|no| O["Insert comms_outbox row<br/>same transaction"]
  O --> T["Dispatcher tick"]
  T --> H{"Hub reachable?"}
  H -->|yes| OKA["Accepted: row SENT"]
  H -->|"no: timeout, 5xx, 429"| BO["Backoff with full jitter;<br/>breaker opens after 5 failures,<br/>one probe per 30 s"]
  BO --> EX{"expiresAt passed?"}
  EX -->|no| T
  EX -->|yes| EXP["Row EXPIRED, never sent late<br/>(OTP after 5 min, reminder after start)"]
  OKA --> CB{"Delivered in time?"}
  CB -->|yes| DONE["Done"]
  CB -->|"no or CommunicationFailed"| ESC["SAFETY: next escalation level locally<br/>others: product shows not delivered"]
  L1 -.->|"never waits on the hub"| ESC
```

### Configuration flow (one place)

```mermaid
flowchart LR
  F["Founder or ops"] -->|"edit mode, provider order,<br/>secret REFERENCES"| DOC["Per-environment channel document<br/>(kiorex-platform channel-config)"]
  F -->|"secret VALUES"| SS[("Secret store")]
  F -->|"per-market routing, quiet hours,<br/>sender IDs (maker-checker)"| MC["MESSAGING_CHANNELS config"]
  F -->|"templates EN/AR, sender profiles<br/>(maker-checker)"| TR["Template registry"]
  DOC --> BOOT{"Validated at boot,<br/>fail closed"}
  BOOT --> HUB["MessagingHub"]
  SS --> HUB
  MC --> HUB
  TR --> HUB
  GATE["Real-mode approval<br/>second super admin"] --> HUB
  HUB --> OPS["Ops view: Communications<br/>health, queues, templates, usage, parity"]
  PRODS["Products"] -->|"only: hub URL, product key id,<br/>request and callback secret refs"| HUB
```

### Purposes and default chains

| Purpose | Default chain | Notes |
|---|---|---|
| OTP | WhatsApp, SMS | 5 min expiry; Passport in-process |
| ACCOUNT_SECURITY | e-mail, SMS | password reset, new device |
| APPOINTMENT_CONFIRMATION / REMINDER / CHANGE | WhatsApp, SMS (e-mail for confirmation and change) | reminders respect quiet hours and expire at the start |
| RESULT_READY | push, WhatsApp, SMS, e-mail | never values or test names |
| ORDER_UPDATE, PRESCRIPTION_UPDATE | push, WhatsApp, SMS | no drug names |
| SAFETY_ALERT | push, SMS, WhatsApp | local alert first, mandatory |
| RECEIPT | e-mail, WhatsApp | |
| RECALL_REMINDER, FAMILY_UPDATE | WhatsApp, SMS | opt-in |
| SUPPLIER_ORDER | e-mail, WhatsApp | purchase orders and quotations to suppliers, dental lab work orders (contracts 1.32.0) |
| MARKETING, REVIEW_INVITATION | one channel | opt-in per channel, never falls back |

Full catalogue (20 purposes, with consent basis, quiet-hours rule and allowed products): `COMMS_PURPOSES` in `@kiorex/contracts`.

## Real-Provider Readiness Pack (2 Dec 2026)

**Read this first.** Every communication and payment adapter below is **BUILT and FIXTURE_TESTED** (exercised against recorded fixtures, local fakes or the `sandbox-fake` PSP). **None has ever been called against the real vendor: every real-provider statement in this pack is UNVERIFIED** until the sandbox run of its checklist is done and recorded. The cross-product harness (`e2e/scripts/xp-run.sh`, results in `platform/traceability/xp-run-results.json`) ran the six master flows with `PSP_MODE=sandbox-fake` and `MESSAGING_MODE=log`: it proves the product chains and the money invariants around the adapters, not the vendors. Prices are not stated anywhere here: the vendor's own price list is the source (rule: never invent prices or fees). Under ADR-101 the Kiorex **MessagingHub** is the single sender for every product, so each messaging account below is configured **once, in the hub**; products never hold provider credentials.

### How every provider goes live (the same five gates)

```mermaid
sequenceDiagram
  autonumber
  participant F as Founder
  participant V as Vendor portal
  participant SS as Secret store
  participant OP as Ops console (super admin A)
  participant OP2 as Second super admin B
  participant K as Kiorex API (staging)
  F->>V: Open account, verify business, request sandbox keys
  F->>SS: Put secret VALUES under the env references (never chat, git or Drive)
  OP->>K: Connection check (references present, webhook URL, signature self-test)
  K-->>OP: Missing names only, never values
  OP->>K: Propose INTEGRATION_MODES real for one integration (sandbox credentials)
  OP2->>K: Approve (maker-checker, different person)
  K->>V: Sandbox call with an idempotency key
  V-->>K: Signed callback or webhook
  K->>K: Verify signature, amount, currency, replay window, then act
  OP->>K: Record the sandbox evidence (run id, fixtures saved with secrets redacted)
  Note over F,K: Production repeats the same steps with live keys after counsel and approvals
```

**Fail-closed checks that must hold in every sandbox and real run** (each is already enforced in code and FIXTURE_TESTED; the sandbox run proves it against the vendor): (1) a real mode without its `INTEGRATION_MODES` approval refuses to send or charge (`NEEDS_HUMAN`), no webhook is accepted; (2) a callback with a bad or missing signature, a stale timestamp or a replayed event id changes nothing (`401` or `DUPLICATE`); (3) an amount or currency that differs from the intent is refused and audited; (4) a mock or sandbox answer is never shown as a real success: the provenance stamp is `SIMULATED`, `SANDBOX` or `LIVE` and only `LIVE` counts in production; (5) a real mode never falls back to a mock adapter; (6) a breaker opens after repeated vendor failures and the product keeps working locally (standalone path); (7) no PHI, drug names or test values in a message body, log, audit row or analytics event.

**Rollback (fastest first, any family):** withdraw the approval (`INTEGRATION_MODES` back to mock by a second super admin: stops on the next call, no deploy); set `<KIND>_MODE=mock` or `PAYMENT_MODE=mock` and redeploy; remove the webhook URL at the vendor; rotate the secret. Money already moved is never reversed by a rollback: refunds go through the refund path.

**Monitoring after go-live (every family):** Integrations Control Center and `/admin/provider-adapters` (mode, fidelity, breaker, last error per adapter and environment); dead letters (`/admin/messaging` dead letters, Kiorex outbox and rx-relay dead letters); delivery and payment rates per provider; reconciliation runs (`POST /admin/reconciliation/psp/run`, daily at 01:00 UTC) with zero `LEDGER_UNBALANCED` and `CAPTURE_WITHOUT_LEDGER`; alert routes are in handbook 08 and are UNVERIFIED until an alert is fired on a real environment.

### Family status at a glance

| Family | Adapter(s) built | Code status | Real provider | Switch (env) | Approval key |
|---|---|---|---|---|---|
| SMS | Egyptian aggregator (data-described wire format), Twilio, generic gateway | BUILT, FIXTURE_TESTED | UNVERIFIED | `SMS_MODE`, `SMS_PROVIDER` | `SMS` |
| WhatsApp Business messages | Meta Cloud API (templates, interactive buttons, 24 h window, tier limits) | BUILT, FIXTURE_TESTED | UNVERIFIED | `WHATSAPP_MODE`, `WHATSAPP_PROVIDER=meta` | `WHATSAPP_CLOUD` |
| WhatsApp assistant (bot) | Deterministic booking state machine on the same number; LLM path separate | BUILT, FIXTURE_TESTED; LLM path launch-locked | UNVERIFIED | flags `kiorex.whatsapp_booking`, `kiorex.whatsapp_ai_assistant`, `growth.assistant_real_model` | `WHATSAPP_CLOUD` |
| E-mail | Amazon SES v2 (SigV4), SMTP relay | BUILT, FIXTURE_TESTED | UNVERIFIED | `EMAIL_MODE`, `EMAIL_PROVIDER=ses or smtp` | `EMAIL`, `SMTP` |
| Push | FCM HTTP v1, APNs (.p8 token), Expo | BUILT, FIXTURE_TESTED | UNVERIFIED | `PUSH_MODE`, `PROVIDERS_PUSH_ENABLED` | `PUSH_FCM`, `PUSH_APNS`, `PUSH_EXPO` |
| Stripe | Test-mode PSP for rehearsals | BUILT, FIXTURE_TESTED | UNVERIFIED (test mode only by design) | `PAYMENT_ENABLED_PSPS=stripe` | `STRIPE` |
| Kiorex Pay gateway | Reference implementation of the neutral gateway contract | BUILT, FIXTURE_TESTED | UNVERIFIED (no counterparty exists yet) | `PAYMENT_ENABLED_PSPS=kiorex_pay` | `KIOREX_PAY` |
| Paymob | Cards, wallet rail (Vodafone Cash and others), HMAC-SHA512 callbacks | BUILT, FIXTURE_TESTED | UNVERIFIED | `PAYMENT_MODE`, `PAYMENT_ENABLED_PSPS=paymob` | `PAYMOB` |
| Fawry | Reference payment, SHA-256 message signature | BUILT, FIXTURE_TESTED | UNVERIFIED | `PAYMENT_ENABLED_PSPS=fawry` | `FAWRY` |
| InstaPay, card gateway, bank IPN | Neutral signed contracts, matching queue | BUILT, FIXTURE_TESTED | UNVERIFIED | `PAYMENT_ENABLED_PSPS=instapay,card,bank_ipn` | `INSTAPAY`, `CARD_GATEWAY`, `BANK_IPN` |
| Bank statement feeds | Berlin Group XS2A, camt.053 and MT940 parsers (SFTP client not built) | BUILT, FIXTURE_TESTED | UNVERIFIED | `PROVIDERS_BANK_FEED_ENABLED`, `KX_WIRE_BANK_FEED` | none in the Integrations Control Center (environment flags plus the channel document) |

### SMS

- **Built:** one interface, `aggregator` (Egyptian bulk-SMS aggregator whose wire format is described by data), `twilio`, `gateway`; delivery reports (DLR) through `POST /api/v1/messaging/webhooks/sms` (per-provider path for a secondary provider); Arabic in UCS-2; consent, quiet hours, test allow-list; OTP through `sms_otp` (Kiorex-generated code, peppered hash, 5 minutes, 5 attempts) or `twilio_verify`.
- **Config keys:** `SMS_MODE=real`, `SMS_PROVIDER`, `SMS_API_URL`, `SMS_API_KEY` (secret reference), `SMS_SENDER_ID`, `SMS_WEBHOOK_SECRET`, `MESSAGING_TEST_ALLOWLIST`; hub chain per purpose in the `MESSAGING_CHANNELS` configuration (maker-checker); OTP: `channels.identity_otp` (`otpPepper` reference) and `PROVIDERS_IDENTITY_OTP_ENABLED`.
- **You supply:** an aggregator contract (Vodafone, Orange, Etisalat or WE reseller) or a Twilio account with Egypt enabled; a **registered alphanumeric sender name** for each brand (Kiorex, Kiorly) approved by the operators; the DLR callback registered at the aggregator; the OTP template wording (legal wording is yours); an IP allow-list entry if the aggregator requires one.
- **Sandbox then real:** (1) connection check (Twilio reads the account; an aggregator has no standard ping and the check says so); (2) test send to your own number only (allow-list), expect SENT then DELIVERED; (3) Arabic text renders; (4) an unsigned DLR is refused 401; (5) an OTP to a number outside the allow-list is refused in sandbox; (6) breaker: point `SMS_API_URL` at a closed port on staging and confirm the send fails closed and falls to the next channel in the purpose chain, never to a mock.
- **Cost drivers:** per-segment price per operator, Arabic messages use more segments, sender-name registration fees, OTP volume. Use the aggregator's price list; no number is assumed here.

### WhatsApp Business messages and the assistant (bot)

- **Built:** Meta Cloud API adapter with template registry (`kx_<kind>_v1` per language), interactive buttons, the 24 hour customer-service window (`WA_WINDOW_CLOSED`, never downgraded to free text), tier and rate budgets, quality updates; inbound webhook `POST /api/v1/messaging/webhooks/whatsapp` verified with `X-Hub-Signature-256`; the assistant rides on the same number (deterministic booking state machine first; the LLM path is separate and launch-locked).
- **Config keys:** `WHATSAPP_MODE`, `WHATSAPP_PROVIDER=meta`, `WHATSAPP_API_KEY` (system-user token, reference), `WHATSAPP_SENDER_ID` (phone-number id), `WHATSAPP_WEBHOOK_SECRET` (Meta app secret), `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_API_URL` (optional), `MESSAGING_TEST_ALLOWLIST`; flags `kiorex.whatsapp_booking`, `kiorex.whatsapp_ai_assistant`, `growth.assistant_real_model`.
- **You supply:** Meta Business verification; a dedicated phone number per brand; a system-user token with `whatsapp_business_messaging`; the webhook subscription (`messages`, `message_template_status_update`, `phone_number_quality_update`); **template approval** for every template and language (export from Ops > Channels > WhatsApp templates); display name approval; for the bot's LLM path: the model provider decision, data-processing terms and counsel sign-off (clinical AI stays off).
- **Sandbox then real:** Meta test number and tester numbers first; template send, button reply, window expiry refusal, a forged webhook refused, quality downgrade lowers the tier cap, the bot books only through the same idempotent hold and confirm as the app (never a second booking path).
- **Cost drivers:** Meta conversation pricing by category (utility, authentication, marketing) and market; template-initiated vs service conversations. Meta's price card is the source.

### E-mail

- **Built:** SES v2 over HTTPS (SigV4, no SDK) and SMTP relay; bounce and complaint suppression from SNS; `List-Unsubscribe` one-click with signed tokens for marketing; mailbox-simulator test path.
- **Config keys:** `EMAIL_MODE`, `EMAIL_PROVIDER=ses|smtp`, `EMAIL_API_URL`, `EMAIL_API_KEY` (reference), `EMAIL_SENDER_ID`, `EMAIL_SES_CONFIGURATION_SET`, `EMAIL_SES_WEBHOOK_SECRET`; SMTP: `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`.
- **You supply:** the sending domains (DNS: SPF, DKIM, DMARC), SES production access (out of the sandbox), the SNS topic and HTTPS subscription confirmation, the From addresses; for Huawei production the equivalent mail service decision.
- **Sandbox then real:** connection check (sending enabled, identity verified, DKIM SUCCESS), test send to your address, the SES mailbox simulator for bounce and complaint (the suppression list must grow, the next send to that address must be refused).
- **Cost drivers:** per-message and data transfer pricing of the chosen mail service; dedicated IP if ever needed.

### Push

- **Built:** FCM HTTP v1 (service-account JWT), APNs HTTP/2 with an ES256 token, Expo; one token per request; dead tokens returned as data and removed; silent pushes refused; closed data allow-list (no PHI in a push). Under ADR-101 the hub sends; the Clinic's own path is behind `PROVIDER_PUSH_ENABLED` (default off).
- **Config keys:** `PUSH_MODE`, `PROVIDERS_PUSH_ENABLED`, `PUSH_FCM_SERVICE_ACCOUNT_JSON` (reference), `PUSH_APNS_KEY_P8` (reference), `PUSH_APNS_KEY_ID`, `PUSH_APNS_TEAM_ID`, `PUSH_APNS_BUNDLE_ID`, `PUSH_EXPO_ENABLED`, `PUSH_EXPO_ACCESS_TOKEN`, `MESSAGING_TEST_ALLOWLIST_SUBS`.
- **You supply:** a Firebase project with both apps (`com.kiorex.app`, `com.kiorly.app`), a service account with the FCM Admin role; an Apple Developer account, App IDs with push, an APNs `.p8` key (Key ID, Team ID); the Expo access token if enhanced security is on. Store builds signed with your accounts (handbook 07).
- **Sandbox then real:** staging app on a real phone, an internal account allow-listed by `sub`, connection check (`validate_only` for FCM), a push arrives, an expired token is removed, a payload with a free-text field is refused.
- **Cost drivers:** FCM and APNs carry no per-message charge from the platform owners at the time of writing; verify on their pages. Apple Developer membership is a yearly fee.

### Payments: Stripe (test mode) and the Kiorex Pay gateway

- **Stripe:** `PAYMENT_ENABLED_PSPS=stripe`, `PAYMENT_ENVIRONMENT=sandbox`, `STRIPE_SECRET_KEY` (`sk_test_` or `rk_test_` only), `STRIPE_WEBHOOK_SECRET`; webhook `/api/v1/pay/webhooks/stripe`. A rehearsal PSP: a live key is refused. It is not an Egyptian funds route; using it for a non-EGP market is a founder decision with counsel.
- **Kiorex Pay gateway:** the reference implementation of the neutral gateway contract (`KIOREXPAY_API_URL`, `KIOREXPAY_API_KEY`, `KIOREXPAY_WEBHOOK_SECRET` 16+ characters, webhook `/api/v1/pay/webhooks/kiorex_pay` signed with `X-Webhook-Timestamp` and `X-Webhook-Signature`). Kiorex Pay and Kiorly Pay are **orchestration, not a stored-money wallet**; there is no counterparty to call yet.
- **You supply:** a Stripe account (test mode is enough for rehearsals); for Kiorex Pay: the licensed partner whose API it fronts, the funds-flow design and **counsel approval (FD-04, COM-3 gate stays)**.

### Payments: Paymob, Fawry and the Egyptian rails

- **Built:** Paymob (cards, wallet rail via `PAYMOB_WALLET_INTEGRATION_IDS`, HMAC-SHA512 callback), Fawry (reference payment, SHA-256 `messageSignature`), InstaPay and card gateway (neutral signed contracts, 300 s replay window), bank IPN with an exact-match-else-queue matcher; per-PSP breaker; idempotent checkout, capture, void and refund; status polling fallback (`POST /admin/payments/poll`); settlement import (`/admin/payments/settlement/import`, idempotent on the file hash; chargeback lines open disputes); daily reconciliation with ledger invariant checks; double-entry ledger (`LedgerTx`, `LedgerEntry`); counsel gate on payout and settlement routes in real mode.
- **Config keys:** `PAYMENT_MODE=real`, `PAYMENT_PROVIDER=vendor`, `PAYMENT_ENABLED_PSPS` (order is preference), `PAYMENT_ENVIRONMENT=sandbox|live` (live explicit in production), `PAYMOB_SECRET_KEY`, `PAYMOB_PUBLIC_KEY`, `PAYMOB_HMAC_SECRET`, `PAYMOB_INTEGRATION_IDS`, `PAYMOB_AUTH_INTEGRATION_IDS`, `PAYMOB_WALLET_INTEGRATION_IDS`, `FAWRY_MERCHANT_CODE`, `FAWRY_SECURE_KEY`, `INSTAPAY_API_KEY`, `INSTAPAY_WEBHOOK_SECRET`, `INSTAPAY_API_URL`, `CARDGW_API_KEY`, `CARDGW_WEBHOOK_SECRET`, `CARDGW_API_URL`, `BANK_IPN_WEBHOOK_SECRET`, `PAYMENT_FINGERPRINT_PEPPER`, `PAY_LINK_SECRET`, `PAY_ROUTING_POLICY`, `PAYMENT_RECORD_FIXTURES_DIR` (staging only).
- **Webhook URLs to register:** Paymob `https://<api>/api/v1/pay/webhooks/paymob` (transaction processed callback on each integration), Fawry `/api/v1/pay/webhooks/fawry`, InstaPay `/api/v1/pay/webhooks/instapay`, card gateway `/api/v1/pay/webhooks/card`, bank IPN `/api/v1/pay/webhooks/bank_ipn`. The return page reads the status from Kiorex, never from redirect parameters.
- **You supply:** Paymob merchant account, integration ids per rail, HMAC secret; Fawry merchant code and secure key; the settlement bank account (bank-only provider payouts; cash settles through the settlement flow); allow-listed callback IPs if the PSP requires them; written fees, refund windows, authorisation expiry and dispute process (`LG-INT-PAY-3..7`); **counsel's funds-flow approval per market** (without it, real-mode payout and settlement routes stay blocked: `COUNSEL_GATE`).
- **Sandbox then real (no real money until the last step):** (1) connection check and signature self-test (a forged payload must fail); (2) book a deposit visit and pay with the vendor's sandbox instrument: one `CAPTURE` ledger transaction, booking deposit PAID, one Clinic deposit; (3) replay the vendor callback: `DUPLICATE`, nothing changes; (4) partial refund twice, then a refund above the remainder is refused; (5) a callback with a different amount or currency is refused and audited; (6) a callback that never arrives: the poll resolves it from the vendor, never by assumption; (7) import the sandbox settlement file twice (same file id), run reconciliation: zero ledger discrepancies, unknown lines reported; (8) payout run in sandbox records the payout at the Clinic once; (9) only after counsel and the second approver: `PAYMENT_ENVIRONMENT=live` with a small internal transaction refunded the same day.
- **Cost drivers:** PSP transaction fees per rail (card, wallet, Fawry reference, InstaPay), refund and chargeback fees, settlement timing; all from the PSP contract. Kiorex never sets or shows a fee that is not configured (unset means no charge).

### Bank statement feeds

- **Built:** `berlin_group` (NextGenPSD2 XS2A account information), `camt053_sftp` (camt.053 and MT940 parsers; the file source is injected), `fixture`; booked entries only, integer minor units, no counterparty names or IBANs returned; `POST /admin/payments/settlement/bank-feed` imports incoming lines as PAYOUT settlement lines (idempotent on the content hash).
- **Config keys:** `channels.bank_feed` (`berlin_group`: `baseUrl`, `accessToken` reference, `consentId`; `camt053_sftp`: `host`, `user`, `privateKey` reference, `directory`), `PROVIDERS_BANK_FEED_ENABLED`, `KX_WIRE_BANK_FEED`.
- **Not built:** the SFTP client (the parser exists); bank-specific onboarding.
- **You supply:** the bank's AIS onboarding or SFTP statement delivery, a registered key and source IP, a sample statement (redacted) to replace the fixture; counsel's settlement gate.
- **Sandbox then real:** import the sample twice (one file), reconciliation matches payouts, a debit line is ignored, an unknown credit is reported, never auto-applied.

### Founder checklist (tick in order; one provider at a time; staging first)

| # | Step | Who | Evidence to keep |
|---|---|---|---|
| 1 | Choose the SMS aggregator and register the Kiorex and Kiorly sender names | Founder | contract, sender-name approval letter |
| 2 | Meta Business verification, numbers, system-user token, webhook subscription | Founder | Business Manager screenshots, token stored in the secret store |
| 3 | Write and submit every WhatsApp template (AR and EN); legal wording reviewed | Founder, counsel | template approval list |
| 4 | Sending domains: SPF, DKIM, DMARC; SES production access (or Huawei mail decision) | Founder | DNS records, AWS case |
| 5 | Firebase project, APNs key, Expo token | Founder | key ids (not values) |
| 6 | Paymob and Fawry merchant accounts, integration ids, sandbox keys | Founder | merchant portal export |
| 7 | Counsel funds-flow approval per market and per route (payout, settlement, commission collection) | Counsel, founder | signed opinion; market counsel record set to APPROVED |
| 8 | Settlement bank account and statement delivery (AIS or SFTP) | Founder, bank | onboarding letter, sample statement |
| 9 | Put every secret value in the secret store under its reference; never paste a value in chat | Founder or SRE | connection check shows Present |
| 10 | Register every webhook URL at its vendor (messaging, PSPs, bank IPN) | Founder or SRE | vendor portal screenshots |
| 11 | Run the sandbox checklist of each family on staging; save fixtures with secrets redacted | SRE | run id, fixtures committed, this pack's status updated from UNVERIFIED |
| 12 | Second super admin approves real mode for ONE integration; monitor a day; next | Two super admins | approval audit rows |
| 13 | Production: repeat 9 to 12 with live keys; one small internal live payment refunded | Founder, SRE | reconciliation run with zero ledger discrepancies |

### Runtime evidence through the communication hub (ADR-101 brief F, 3 Dec 2026)

The private stack runs the real hub (kiorex-platform) with the Clinic, Pharmacy and Lab sending through it (flags ON and primary mode on the private stack only; mock providers; run `xp-2026-12-03T22-14-40-076Z`): F1 an OTP whose WhatsApp attempt fails moves to SMS and is delivered once; F2 shadow mode keeps the legacy send and records a matching hub dry run; F3 primary mode sends once and the signed status callback reaches the Clinic; F4 with the hub down the Pharmacy keeps working and its WhatsApp staff alert stays on the existing sender; F5 with the hub down the Lab's critical value raises the alert and escalates locally, the hub row queues and is delivered once after the restart; F6 a WhatsApp STOP suppresses the number in the hub, the opt-out reaches the Clinic, the next review invitation is suppressed and the next reminder still goes; F7 tenant isolation and F8 replay refusal at the ingress; F9 no phone number, code or variable value in any log or Kiorex event of the run. Four product defects were found and fixed during the run (hub fallback on a FAILED receipt, Pharmacy staff alerts outside the purpose chain, Lab recipient kind and Lab recipient reference). This is evidence for the hub and the products' wiring, **not** for any real provider: every provider below stays UNVERIFIED until its sandbox run.

### What the cross-product harness already proves (fixture mode) and what it cannot

Proven on the private stack with `sandbox-fake` and `log` messaging (see `xp-run-results.json` for the run id, commits and counts): a deposit is captured once even when the checkout is completed twice in parallel; the capture, release and payout post balanced ledger transactions; the payout is recorded once at the Clinic; a settlement file imported twice is one file; reconciliation reports an unknown PSP line and no ledger discrepancy; a payment whose callback never arrives is never marked paid; Gate D invariants hold over everything the run wrote. **Not provable without the vendors:** real signature formats, real delivery receipts, real template approval behaviour, real settlement file layouts, real timeouts and rate limits, real costs. Those stay UNVERIFIED until step 11 of the checklist.

## Counsel pack: data processing by the communication and payment layers (2 Dec 2026)

> **Warning** For counsel review, not legal advice. This section states what the software does and what we propose to ask providers for. It draws no legal conclusion. Every statement about law (Egypt's Personal Data Protection Law No. 151 of 2020 and its executive regulations, cross-border transfer, licensing) is a question for counsel. No provider account exists yet and no real provider has been called, so provider facts below are taken from the providers' public positioning and must be confirmed against the signed terms.

**Why now.** Under ADR-101 the Kiorex platform sends every SMS, WhatsApp message, e-mail and push notification on behalf of every Kiorly product, including clinics, pharmacies, labs and radiology centres that are not on the Kiorex marketplace. Kiorex therefore handles their patients' and staff's contact data for delivery. Payments already run through Kiorex for marketplace bookings. Counsel needs to confirm the roles (controller, processor, sub-processor) and the contract chain before any real provider is switched on.

### What the hub sends and stores, per provider family

| Provider family | Personal data sent to the provider | Personal data the hub stores, and for how long | Data location (to confirm) |
|---|---|---|---|
| WhatsApp (Meta Cloud API) | Recipient phone number; rendered message from an approved template (organisation name, appointment date and time, first name if the template uses it, an opaque link); never results, diagnoses or drug names. Patients may reply with free text, which Meta carries to us. | Recipient address encrypted until 7 days after the message is final, then purged; keyed hash of the number kept for opt-out; status rows 13 months; inbound reply text forwarded to the sending product only, not kept in the hub after forwarding (real mode stores no message bodies) | Meta global infrastructure; outside Egypt |
| SMS (local aggregator; Twilio as second provider) | Phone number; rendered text as above; sender ID | Same as WhatsApp | Aggregator: Egypt (to confirm per vendor); Twilio: United States and other regions |
| E-mail (Amazon SES; SMTP relay as fallback) | E-mail address; subject and body from the template; for marketing only, an unsubscribe link carrying a keyed hash, not the address | Same; hard bounces and complaints add the address hash to the suppression list | AWS region of the account (kx-test is Frankfurt); the planned Egypt production cloud (Huawei) has no equivalent service, so e-mail is likely to stay cross-border |
| Push (Firebase Cloud Messaging, Apple Push Notification service, Expo) | Device token; title and body from the template; opaque ids for the deep link | Device tokens stay in each product; the hub keeps them only inside the request and purges them after 7 days; dead tokens are reported back by opaque device id | Google, Apple, Expo: global, mostly United States |
| Stripe (test mode only today) | Opaque Kiorex payment id and amount; the payer enters card and billing details on Stripe's hosted page, so card data never reaches Kiorex | Payment id, amount, status, provider reference; no card number | United States and EU (Stripe's entities to confirm) |
| Paymob | Opaque payment id and amount; billing fields are fixed placeholders (no patient name, e-mail or phone is sent); card entered on Paymob's hosted page | As Stripe | Egypt (to confirm) |
| Fawry | Opaque payment id (merchant reference), amount, optional opaque customer profile id; card tokenised in Fawry's hosted fields | As Stripe | Egypt (to confirm) |
| Kiorex Pay licensed partners (not yet chosen) | Payment instructions with opaque ids and amounts; for provider payouts, the provider business's bank account details | Ledger entries (amounts, ids); provider bank details per the payout set-up | Depends on the partner |

Retention summary (built as described, to be confirmed by counsel as adequate): contact points and template variables are purged 7 days after a communication is final (OTP variables at provider acceptance) in the hub and in every product's outbox (Clinic 1461c1a4 on main and d3e3cb29 on kiorex, Pharmacy f7dede3, Lab daac001, Radiology and Dental 3985cd4); keyed address hashes for opt-out are kept until the opt-out is lifted; status, audit and usage rows (ids, codes, counts, no content) are kept 13 months. Logs and events never contain a phone number, e-mail address, token or message text.

### Sub-processors and data flows

```mermaid
flowchart LR
  T["Kiorly tenant (clinic, pharmacy, lab, radiology, dental)<br/>controller of its patients' data (to confirm)"] -->|"contact data + template variables<br/>signed request"| K["Kiorex platform hub<br/>processor for delivery (to confirm)"]
  K --> M["Meta (WhatsApp)"]
  K --> S["SMS aggregator / Twilio"]
  K --> E["Amazon SES"]
  K --> P["FCM / APNs / Expo"]
  K --> H[("Kiorex hosting<br/>AWS Frankfurt today; Huawei Egypt planned")]
  PT["Patient paying online"] -->|"card on hosted page"| PSP["Stripe / Paymob / Fawry"]
  K -->|"opaque payment id, amount"| PSP
  K -->|"payout instructions"| LP["Kiorex Pay licensed partner"]
```

### Clauses to request in each provider DPA (and in the Kiorly tenant terms)

- **Purpose limitation:** the provider processes the data only to deliver the message or payment, not for its own marketing, profiling or model training.
- **Sub-processor notice:** a current list, advance notice of changes, and a right to object.
- **Breach notice:** notification without undue delay with a fixed maximum (counsel to set the hours that Law 151/2020 and its regulations require), with the facts we need to notify the regulator and data subjects.
- **Deletion:** deletion or return at the end of the service and on request; confirmation of the provider's own retention of message content and delivery logs (Meta, SMS operators, SES, push services each keep logs).
- **Audit:** audit reports (SOC 2, ISO 27001) and a right to audit or to receive answers to a security questionnaire.
- **Transfer safeguards:** where data leaves Egypt, the mechanism the law accepts (licence or permit from the data protection centre, contractual safeguards, or another basis counsel identifies), and the provider's cooperation with it.
- **Confidentiality and security:** staff confidentiality, encryption in transit and at rest, access control.
- **Assistance:** help with data subject requests and with any impact assessment.
- For the **Kiorly tenant terms:** Kiorex's role in delivery, the list of Kiorex sub-processors above, the retention above, and the tenant's duty to hold a lawful basis and consent for each message purpose.

### Questions for counsel

1. Under Law 151/2020, is each Kiorly tenant the controller of its patients' contact data and Kiorex its processor for message delivery, or is Kiorex a controller for any part (for example the cross-tenant opt-out list, or marketplace patients)?
2. Do clinics, pharmacies, labs and radiology centres need their own licence or registration with the Personal Data Protection Centre, and does Kiorex need one as a processor, as a controller, or both? Do contact details sent with a health-related purpose (an appointment reminder, a "result ready" notice) count as sensitive personal data, given that no clinical content is sent?
3. Which transfers in the table leave Egypt (Meta, Twilio, SES, FCM, APNs, Expo, Stripe, AWS Frankfurt hosting), and what does each need: a licence or permit, specific contractual clauses, consent, or something else? Does moving production hosting to Huawei Egypt change the answer when the message providers are still abroad?
4. Is the retention above adequate and defensible (7-day purge of contact data, keyed hashes kept for opt-out until lifted, 13 months for status and audit rows with no content)?
5. What breach-notification time and content must Kiorex commit to towards tenants, and tenants towards the regulator and patients?
6. Is the consent model sound: the tenant asserts the basis per message; transactional messages (reminders, confirmations, receipts) are sent without marketing opt-in and honour opt-outs; marketing, recalls and family updates need opt-in; a STOP reply in the hub is shared with every product that messaged the patient for that organisation?
7. May Kiorex share a patient's opt-out across Kiorly products of the same organisation, and across organisations (it does not do the latter today)?
8. For payments: is Kiorex, as orchestration that never holds card data or funds, outside any payment licensing requirement in Egypt, and what must the licensed Kiorex Pay partner's agreement contain? (This repeats the open funds-flow question on the counsel list.)
9. Is a data processing agreement with each provider enough, or do Meta's, Google's, Apple's and Amazon's standard terms (which are not negotiable) need an additional assessment?
10. What must the patient-facing privacy notice and the Kiorly tenant terms say about these providers and transfers?

Owner: founder, with counsel. Status: **NEEDS_HUMAN**. The founder action is listed in handbook 09 and `_docs/LAUNCH_PREPARATION_GUIDE.md`.

## Contracts

`@kiorex/contracts` carries versioned events, flags and the OpenAPI documents (events, flags catalogue, notification layer, org import). Radiology referral handoff arrived in contracts 1.19.0; the single communication layer (communications OpenAPI, purpose catalogue, five Communication* events, six launch-locked flags) in 1.28.0. Consumers install vendored tarballs; the registry publish is deferred.
