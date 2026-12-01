# Provider configs and integrations

*Handbook 06 of 12. Status as of 1 Dec 2026. Authoritative detail lives in `kiorex-platform/Docs/`: `CHANNEL_CONFIGURATION.md`, `CONFIGURATION_CATALOG.md`, `INTEGRATION_GO_LIVE_RUNBOOK.md`, `INTEGRATION_RUNBOOK_MESSAGING.md`, `INTEGRATION_RUNBOOK_PAYMENTS.md`, `PAYMENTS_UNIFIED_LAYER.md`. Also `../integrations/PROVIDER_GO_LIVE.md` and `../integrations/PASSPORT_ENTRY_CONTRACT.md`.*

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

## Contracts

`@kiorex/contracts` carries versioned events, flags and the OpenAPI documents (events, flags catalogue, notification layer, org import). Radiology referral handoff arrived in contracts 1.19.0. Consumers install vendored tarballs; the registry publish is deferred.
