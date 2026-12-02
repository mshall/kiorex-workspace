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
| MARKETING, REVIEW_INVITATION | one channel | opt-in per channel, never falls back |

Full catalogue (19 purposes, with consent basis, quiet-hours rule and allowed products): `COMMS_PURPOSES` in `@kiorex/contracts`.

## Contracts

`@kiorex/contracts` carries versioned events, flags and the OpenAPI documents (events, flags catalogue, notification layer, org import). Radiology referral handoff arrived in contracts 1.19.0; the single communication layer (communications OpenAPI, purpose catalogue, five Communication* events, six launch-locked flags) in 1.28.0. Consumers install vendored tarballs; the registry publish is deferred.
