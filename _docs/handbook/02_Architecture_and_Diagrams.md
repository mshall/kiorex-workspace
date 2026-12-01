# Architecture and diagrams

*Handbook 02 of 12. Status as of 1 Dec 2026. Part A is the summary; Part B is the full diagram atlas with source references; Part C holds the governing standards.*

## Part A. Summary

### Principles

- Products never share a database and never import each other's source. They integrate only through versioned contracts (`@kiorex/contracts`), HMAC-signed REST requests and transactional-outbox webhooks. Shared logic ships as pure packages consumed as vendored tarballs (no registry).
- Three layers (ADR-074): shared platform capabilities (identity, tenancy, flags, config, audit, outbox), vertical products (Clinic, Pharmacy, Lab, Radiology, Dental) on the Kiorly Vertical Framework (ADR-070), and market packs (country, tax, terminology).
- Every provider is behind an adapter that defaults to MOCK; real mode is gated and fails closed.
- Every tenant-owned table is scoped by organisation; a structural test checks this on Clinic (247 models), Pharmacy (103) and Lab (165).

### Layers and components

```mermaid
flowchart TB
  subgraph L3["Layer 3: market packs"]
    EG["Egypt: language, tax lines, terminology"]
    MM["Mock country ZZ: proves availability gating"]
  end
  subgraph L2["Layer 2: vertical products (KVF manifests)"]
    CLI["Clinic"]
    PHA["Pharmacy"]
    LAB["Lab"]
    RAD["Radiology"]
    DEN["Dental"]
  end
  subgraph L1["Layer 1: shared capabilities"]
    ID["Identity and Passport"]
    TEN["Tenancy and RBAC"]
    FLG["Flags and config"]
    OUT["Outbox, inbox, audit"]
    PAYL["Pay contract"]
    ENG["Engines package: policy, config resolver, inbox"]
  end
  L3 --> L2 --> L1
```

### Conceptual data model

Conceptual only; each product owns its own schema.

```mermaid
erDiagram
  ORGANISATION ||--o{ BRANCH : has
  ORGANISATION ||--o{ STAFF_MEMBER : employs
  ORGANISATION ||--o{ PATIENT : registers
  PATIENT ||--o{ ENCOUNTER : has
  ENCOUNTER ||--o{ PRESCRIPTION : issues
  ENCOUNTER ||--o{ LAB_ORDER : requests
  ENCOUNTER ||--o{ IMAGING_REFERRAL : requests
  LAB_ORDER ||--o{ LAB_RESULT : produces
  IMAGING_REFERRAL ||--o| IMAGING_REPORT : produces
  PRESCRIPTION ||--o{ DISPENSE : fulfilled_by
  ENCOUNTER ||--o| INVOICE : billed_by
  INVOICE ||--o{ PAYMENT : settled_by
  PAYMENT ||--o| COMMISSION_CLAIM : may_create
  PATIENT }o--o{ GLOBAL_PATIENT_LINK : matched_to
```

### eRx prescription lifecycle (simplified state machine)

Never described as integrated with a national system or legally valid. Controlled medicines are always blocked.

```mermaid
stateDiagram-v2
  [*] --> Issued: doctor signs off the visit
  Issued --> PharmacyChosen: patient chooses a pharmacy
  PharmacyChosen --> Relayed: relay with token
  Relayed --> Verified: pharmacy verifies signature and trust level
  Verified --> Dispensed: single dispense
  Issued --> Cancelled: doctor cancels
  PharmacyChosen --> Cancelled
  Relayed --> Cancelled
  Issued --> Superseded: replaced by a new prescription
  Cancelled --> [*]
  Superseded --> [*]
  Dispensed --> [*]
```

### Tests protecting the architecture

Fitness rules R1 to R14 (import-cycle ratchet, no product imports another product's source), registry conformance in four modes, contracts compatibility gate, and tenancy structure: `platform` suite 42 of 42 pass (Phase 0, local).

---

## Part B. Diagram atlas

The atlas below holds the system overview, eRx sequence and trust levels, Lab referral and result, Radiology referral with PACS and Drive export, the provider configuration layer, the patient identity engine, environments (AWS kx-test and Huawei Egypt), and the Radiology and Dental product paths.


One place for the eight diagrams people ask for most. Each diagram names its source documents; the source documents win if they disagree with this page. Mermaid renders on GitHub and in the PDF pipeline (`_docs/pdf`).

**Nothing here is deployed by this page, and nothing here claims a vendor, regulator or legal approval.** Every box carries one of the status labels below.

### Status legend

| Label | Meaning |
|---|---|
| **BUILT** | Code exists, is tested in this repo, and is pushed. Not the same as deployed or validated outside the repo. |
| **FIXTURE_TESTED** | Tested against recorded fixtures or a local mock server (HTTP on loopback, a local Orthanc, a mock SMTP). No live counterpart was used. |
| **SIMULATED** | A built-in simulator stands in (analyzers, PSPs, WhatsApp, modalities). Output is synthetic. |
| **OFF** | Built, but a flag or mode keeps it disabled by default. |
| **UNVERIFIED** | Depends on a human, vendor, regulator or counsel and has not been checked. |
| **NOT BUILT** | Planned or documented only. |

Standing facts (read before quoting any diagram): nothing is deployed from this programme, no `tofu apply` was run for it, no KMS key exists, no live PSP, WhatsApp, Google OAuth, analyzer, PACS vendor or legal-signature provider has been used, and **eRx is not described as integrated with any national system and is not legally valid without written confirmation from counsel.**

---

### 1. System overview

Sources: `KX-08_Target_Architecture_and_Repositories.md`, Part C of this document, `phase0/MATURITY_MATRIX.md`, `LLM_HANDOFF.md` section 11.

```mermaid
flowchart TB
  subgraph Patients["Patients"]
    PA["Kiorex patient app<br/>(kiorex-platform/apps/mobile, com.kiorex.app)"]
    PW["Kiorex web and ops console"]
  end
  subgraph Staff["Provider staff"]
    SA["Kiorly staff app<br/>(kiorly, com.kiorly.app)"]
    CW["Clinic web"]
    PHW["Pharmacy web"]
    LW["Lab web"]
    RW["Radiology and Dental web"]
  end
  PASS["Kiorex Passport<br/>(kiorex-account) OIDC, MFA policy, SCIM"]
  subgraph Kiorex["Kiorex platform (kiorex-platform)"]
    MK["Marketplace, vault, wallet,<br/>diagnostics, Pay, relay, ops"]
  end
  subgraph Kiorly["Kiorly products (each works alone, own database)"]
    CL["Clinic<br/>(kiorly-clinics-management)"]
    PH["Pharmacy<br/>(kiorly-pharmacy)"]
    LB["Lab<br/>(kiorly-lab)"]
    RD["Radiology and Dental<br/>(kiorly-radiology)"]
  end
  subgraph Shared["Shared pure packages (vendored tarballs, no network)"]
    CT["@kiorex/contracts<br/>events, flags, OpenAPI"]
    EC["@kiorex/erx-core"]
    PI["@kiorex/patient-identity"]
    PC["@kiorex/pay-contract"]
  end
  PA --> MK
  PW --> MK
  SA --> CL
  SA --> PH
  SA --> LB
  CW --> CL
  PHW --> PH
  LW --> LB
  RW --> RD
  PASS -. "sign-in for every product" .-> MK
  PASS -.-> CL
  PASS -.-> PH
  PASS -.-> LB
  PASS -.-> RD
  CL <-- "versioned events, HMAC REST,<br/>transactional outbox" --> MK
  PH <--> MK
  LB <--> MK
  RD <--> MK
  Shared -. "vendored" .-> Kiorex
  Shared -. "vendored" .-> Kiorly
```

| Part | Status |
|---|---|
| Clinic, Pharmacy, Lab, Radiology, Dental, Kiorex platform, Passport, staff app, patient app | **BUILT** and pushed; only the Clinic (one designated real organisation) is live on kx-test |
| Cross-product events over the outbox | **BUILT**, e2e 8/8 (session report) on a local stack |
| Passport as production IdP | **UNVERIFIED**: production IdP choice (Cognito default) is a founder decision |
| Dental | **BUILT** engine, flags OFF, hosted in `kiorly-radiology` (ADR-095) |

---

### 2. eRx flow with signing and trust levels

Sources: `erx/ERX_SIGNING_RUNBOOK.md`, `erx/ERX_STATUS.md`, ADR-066, `LLM_HANDOFF.md` sections 33 to 38 and 40, `kiorex-erx-core/README.md`.

```mermaid
sequenceDiagram
  autonumber
  participant D as Doctor (Clinic)
  participant C as Clinic API
  participant K as KMS key (AWS or Huawei)
  participant X as Kiorex platform (vault, relay)
  participant P as Patient app
  participant R as Pharmacy
  D->>C: sign off visit
  C->>C: immutable snapshot, digest, validity (org, market, default 14 days)
  opt ERX_SIGNER is aws-kms or huawei-kms (default OFF)
    C->>K: sign statement (ES256)
    K-->>C: detached JWS (level L2)
  end
  C->>X: PrescriptionIssued (signature only if content matches signed content)
  X->>P: record in vault, patient chooses a pharmacy
  P->>X: PrescriptionPharmacyChosen
  X->>C: notice to the doctor
  X->>R: relay to the chosen pharmacy (kxrx2 token)
  R->>X: fetch JWKS (trusted URL list only)
  R->>R: verify signature, compute level, store status
  alt level below the policy minimum and ERX_TRUST_ENFORCE on
    R-->>R: block sign-off and dispense (409 RX_TRUST_LEVEL_TOO_LOW)
  else allowed
    R->>R: dispense, single dispense, no controlled medicines
  end
  C->>X: Cancelled or Superseded (travels to the pharmacy)
```

### Trust levels

```mermaid
flowchart LR
  L0["L0<br/>local-dev signer<br/>never production"]
  L1["L1<br/>no signature,<br/>marketplace token (Kiorex reports L1)"]
  L2["L2<br/>server signature, KMS key,<br/>verified against JWKS"]
  L3["L3<br/>NOT BUILT"]
  L4["L4<br/>NOT BUILT"]
  L0 --> L1 --> L2 --> L3 --> L4
  POL["Default minimum<br/>standard L2, chronic L2,<br/>controlled BLOCKED always"]
  L2 --- POL
```

| Piece | Status |
|---|---|
| erx-core 0.4.0 (state machine, validity, trust, JWS, JWKS, 51 tests) | **BUILT** |
| Signing in Clinic, verification in Pharmacy, notices, consent introspection, metrics | **BUILT, OFF** by default; tested with fake KMS clients and local doubles |
| Managed KMS key, AWS or Huawei SDK, JWKS in production | **NOT BUILT** in the environment (no key exists; KMS tofu modules are validated and never applied) |
| `ERX_TRUST_ENFORCE` | Keep **OFF** until a key exists: on without a key blocks every prescription |
| L3 and L4, a single source for the trust policy, Kiorex-reported level for marketplace tokens | **NOT BUILT** |
| Legal validity of a server signature, any national eRx integration | **UNVERIFIED**: counsel and regulator; do not describe eRx as integrated or legally valid |

---

### 3. Laboratory referral and result flow

Sources: `lab/LAB_STATUS.md`, `lab/LAB_ENGINE.md`, ADR-064, ADR-065, ADR-093, ADR-094.

```mermaid
flowchart TB
  subgraph Origin["Order origins"]
    O1["Clinic electronic lab order<br/>(ADR-094, PDF with QR)"]
    O2["Telemedicine, patient upload,<br/>external doctor (Kiorex)"]
  end
  O1 -- "LabOrderIssued" --> KX["Kiorex diagnostics<br/>wallet, lab comparison,<br/>fees by origin (flags launch-locked)"]
  O2 --> KX
  KX -- "patient chooses a lab" --> LAB["Lab electronic-order intake<br/>(Lab Network, participation switches)"]
  LAB --> WL["Worklist API (ADR-093)"]
  WL --> GW["Gateway agent (apps/gateway)<br/>store and forward"]
  GW --> AN["Analyzers<br/>SIMULATED or FIXTURE_TESTED only"]
  AN --> GW --> QC["Results, QC, critical values,<br/>corrections"]
  QC --> REL["Release (maker-checker)"]
  REL --> VER["Report verification v2 (ADR-064)<br/>opaque ref, short code,<br/>HMAC platform attestation, revocation"]
  REL -- "result back" --> KX
  KX --> PAT["Patient app and vault"]
  REL -.-> FHIR["FHIR R4 read-only export<br/>(flag OFF)"]
```

| Piece | Status |
|---|---|
| Lab engine, device registry, policy layer, Lab Network, 13 Lab web screens | **BUILT**; Lab API 412 unit and 371 e2e (session report), gateway 172/172 (re-run 30 Nov) |
| Analyzer drivers and gateway | **SIMULATED** and **FIXTURE_TESTED**; no real analyzer was connected |
| Report verification | **BUILT**; HMAC attestation is not a legal signature |
| FHIR export, central procurement, consolidated accounting | **BUILT**, flags OFF, no certification claimed |
| Kiorex diagnostics wallet and payments | **SIMULATED** payments; flags launch-locked |
| Pilot-clinic prescriber gate (OFF, then WARN, then ENFORCE) | **NOT APPLIED**; a platform admin performs each step (`lab/LAB_STATUS.md`) |
| Real analyzers, LOINC data licence review, legal-signature provider, pathologist, regulator | **UNVERIFIED** |

---

### 4. Radiology referral flow, PACS (DICOMweb) and Drive export

Sources: `radiology/RAD_PRODUCT_ARCHITECTURE.md`, ADR-098, ADR-069 to ADR-075, Clinic commit `07005486` (contracts 1.19.0), `radiology/RAD_STATUS.md`.

```mermaid
flowchart LR
  subgraph CL["Clinic"]
    G{"Prescriber gate<br/>fail closed, default ENFORCE<br/>consent RADIOLOGY_REFERRALS"}
    RF["Radiology referral<br/>immutable, versioned, hashed snapshot<br/>opaque reference (never in an event)"]
  end
  G --> RF
  RF -- "RadiologyReferralIssued / Cancelled / Superseded<br/>(outbox)" --> KX["Kiorex<br/>/me/imaging/referrals"]
  KX --> PAT["Patient app: centres, booking"]
  PAT -- "booking" --> RM
  subgraph RM["kiorly-radiology API"]
    VR["Referral verification,<br/>screening, slot rules"]
    EX["Exam, study association,<br/>report, signing, critical findings"]
    CFG["Integrations config<br/>flags OFF, secrets by reference"]
    Q["Queues: pacs_attachments, drive_exports<br/>backoff, lease, dead letter"]
  end
  VR --> EX
  EX --> CFG --> Q
  MOD["Modality"] -- "C-STORE" --> PACS[("Tenant PACS<br/>QIDO, WADO, STOW")]
  EDGE["Edge Gateway<br/>MWL and MPPS<br/>(no real modality tested)"] -.-> RM
  Q -- "report as DICOM SR (STOW)" --> PACS
  PX["Read-only DICOMweb proxy<br/>5 minute study token"] --> PACS
  VIEW["Viewer (OHIF-style)"] --> PX
  Q -- "resumable upload, scope drive.file<br/>consent, disconnect" --> GD[("Tenant Google Drive")]
```

| Piece | Status |
|---|---|
| Clinic referral snapshot, gate, events (contracts 1.19.0) | **BUILT**, flag `clinic.radiology_referral_handoff`, additive migration; not deployed |
| Radiology domain, API, web, Edge Gateway core | **BUILT**; clinical AI disabled; integrations NOT_VALIDATED |
| PACS DICOMweb (QIDO, WADO, STOW, TLS, mTLS, viewer proxy, SR attach-back, MWL builder) | **FIXTURE_TESTED** against a real local Orthanc 1.13.1 (synthetic data); flag `radiology.pacs.dicomweb` **OFF** |
| Google Drive export | **FIXTURE_TESTED** against a mock server only; flag `radiology.drive_sync` **OFF**, `RM_DRIVE_MODE=off|mock|real` |
| Real Google OAuth client and a real account run | **UNVERIFIED** (needs a human) |
| Vendor PACS, real modality and Edge DICOM listener, KMS-backed secret store | **UNVERIFIED** / **NOT BUILT** |
| Dental | production-shaped product **BUILT** (BETA manifest, flags **OFF**), see section 8 |

---

### 5. Provider configuration layer (payments, WhatsApp, bot, email, SMS)

Source: `CHANNEL_CONFIGURATION.md` (diagrams there are the detailed ones), `integrations/PROVIDER_GO_LIVE.md`, `INTEGRATION_GO_LIVE_RUNBOOK.md`, `PAYMENTS_UNIFIED_LAYER.md`.

```mermaid
flowchart TB
  DOC["env/channels/&lt;env&gt;.json<br/>modes, provider choice,<br/>secret REFERENCES only"]
  SEC["Secret store<br/>AWS Secrets Manager (test, staging)<br/>Huawei CSMS (Egypt production)"]
  DOC --> BOOT["bootChannelConfig() at boot<br/>validate (fail closed),<br/>resolve references"]
  SEC -. "values, never logged" .-> BOOT
  BOOT --> POL{"Environment policy"}
  POL -- "dev, test, staging" --> SIM["simulated or sandbox<br/>(allow-list recipients)"]
  POL -- "prod" --> LIVE["simulated until approved,<br/>then live (second super admin)"]
  SIM --> AD["Adapters"]
  LIVE --> AD
  subgraph AD["Adapters (contract-tested against local mocks)"]
    PAY["Payments: Paymob, Fawry, Stripe test mode,<br/>Kiorex Pay"]
    WA["WhatsApp Business Cloud:<br/>messages and assistant (bot)"]
    EM["Email: SES, SMTP relay"]
    SMS["SMS: aggregator, Twilio-style"]
  end
  AD --> OPS["Ops screen /channels-config<br/>SET or MISSING, safe test, dead letters"]
```

| Piece | Status |
|---|---|
| Config layer, validators, environment policy, ops screen, dead-letter and retry | **BUILT** |
| Every adapter | **FIXTURE_TESTED** against local mocks (real HTTP and a real local SMTP server) |
| Any live PSP, WhatsApp number or template, SES, aggregator | **UNVERIFIED**: no credential exists, nothing ran against a vendor |
| Stripe `live` | not offered; test mode only |
| Real-mode approval | needs a second super admin; funds-flow and licensing questions need counsel |

---

### 6. Patient identity engine

Sources: `identity/PATIENT_IDENTITY.md`, ADR-097, `kiorex-patient-identity/README.md`.

```mermaid
flowchart TB
  subgraph Intake["Intake channels"]
    I1["Front desk registration"]
    I2["QR self-registration link (kxrg1)"]
    I3["Digital Health Passport scan (kxhp1)"]
    I4["Kiosk, WhatsApp invite, offline draft"]
    I5["Bulk import"]
    I6["OCR and speech drafts<br/>(a human confirms)"]
  end
  Intake --> ENG
  subgraph ENG["@kiorex/patient-identity (pure, no network, no PII in errors)"]
    N["Arabic and Latin name keys,<br/>EG national ID, phone"]
    M["Explainable matcher<br/>VERIFIED_EXISTING needs a strong identifier"]
    B["Blind index, masking"]
    CM["Completeness L1 to L4 per vertical"]
  end
  ENG --> OUT{"Outcome"}
  OUT -- "strong identifier agrees" --> V["VERIFIED_EXISTING"]
  OUT -- "name, date of birth, phone only" --> PM["POSSIBLE_MATCH: human review"]
  OUT -- "disagreement" --> CF["CONFLICT"]
  OUT -- "nothing" --> NM["NO_MATCH: create"]
  V --> PRD["Clinic, Pharmacy, Lab, Radiology (adopters)"]
  PM --> PRD
  PRD -- "minimal-PII events" --> KX["Kiorex platform (Passport records)"]
```

| Piece | Status |
|---|---|
| Engine 0.1.2, 227+ tests, synthetic bench of 50k records (0 false merges, recall 0.96) | **BUILT**; the bench is synthetic, not a clinical validation |
| Adoption in Clinic, Pharmacy, Lab, Radiology and the platform (shared phone no longer attaches a different person) | **BUILT**, merged, `[skip ci]`, not deployed |
| OCR and speech | **FIXTURE_TESTED** on synthetic data only (`kiorex-identity-ml-eval`); hosting on Huawei Egypt open |
| Insurance eligibility adapters, onboarding analytics beyond the first version | **NOT BUILT** or open (delivery report, "Still open") |
| SA and AE country adapters | scaffolds only |
| Secrets `PATIENT_REG_LINK_KEYS`, `HEALTH_PASSPORT_KEYS` | in the kx-test secret bags; production boot refuses without them |

---

### 7. Environments: AWS kx-test and Huawei Egypt

Sources: `environments/ENVIRONMENTS.md`, `environments/KX_TEST_COST_RIGHTSIZING_PLAN.md`, founder decision of 30 Nov 2026 (kx-test is AWS, the Egypt launch is Huawei), `LAUNCH_PREPARATION_GUIDE.md` section 0.

```mermaid
flowchart TB
  subgraph Code["Same code, same contracts, cloud-agnostic ports"]
    SS["SecretStore port"]
    KS["Signer port (KMS)"]
    ST["Object storage, queue, SMTP, HTTPS only"]
  end
  subgraph AWS["AWS kx-test (test plane, eu-central-1) EXISTS"]
    A1["Clinic live: one designated real organisation<br/>(the real pilot organisation, do not touch)"]
    A2["Platform, Passport, Pharmacy, Lab: synthetic data"]
    A3["Secrets Manager, KMS module validated, NOT applied"]
  end
  subgraph HW["Huawei Cloud Egypt (pilot and prod) NOT PROVISIONED"]
    H1["Egypt launch target"]
    H2["CSMS secrets, DEW or KMS key (module validated, NOT applied,<br/>plan needs human read-only credentials)"]
    H3["Hosting of OCR, speech, PACS: open decisions"]
  end
  Code --> AWS
  Code --> HW
  PROMO["Promotion rule: ask carry-over or separate<br/>before test, then pilot, then prod"]
  AWS -. "test, then pilot" .-> PROMO -.-> HW
  PILOT["pilot and prod share one data plane<br/>(pilot = hostnames and tenant cohort)"]
  HW --- PILOT
```

| Environment | Meaning | Status |
|---|---|---|
| kx-dev, kx-staging | reserved names | NOT PROVISIONED |
| **kx-test** | AWS test plane; the live Clinic exists here | EXISTS (one real organisation, rest synthetic) |
| kx-pilot, kx-pro | real customers, one shared prod data plane | NOT PROVISIONED; Egypt on Huawei is **UNVERIFIED** (account, region services, residency, counsel) |

Rules: no deploy, no `tofu apply` and no paid resource without the founder; every Clinic `main` push carries `[skip ci]` unless a deploy is intended.

---

### 8. Radiology and Dental as production products, and the patient results path

Radiology (RM) and Dental (DM) are built as production products, not experiments: a Postgres-backed API with row level security, audit, idempotency and fail-closed production mode, a web workspace (EN and AR, light and dark, axe-checked), a staff app module, and a patient-app path. They stay behind flags that default OFF because the founder's Phase 0 verdict is NO-GO (gates F and G not passed) and because the items in the table below need a vendor, a regulator or counsel. "Production product" here describes the build; it is not a launch approval and nothing is deployed.

Each product has the full diagram set (architecture, sequence, state machines, ER, deployment, swimlane) in its own document; every block was rendered with the Mermaid CLI on 1 Dec 2026 to check that it parses:

| Product | Diagram set | Product guide |
|---|---|---|
| Radiology | `../radiology/RAD_PRODUCT_ARCHITECTURE.md` (7 diagrams) | `../radiology/RAD_RUNBOOKS.md`, `../radiology/RAD_STATUS.md` |
| Dental | `../dental/DENTAL_PRODUCT_GUIDE.md` (8 diagrams) | `../dental/DENTAL_PRODUCT_GUIDE.md`, `../dental/DENTAL_STATUS.md` |

#### 8.1 Where each product reaches people

```mermaid
flowchart TB
  subgraph STAFF["Staff: Kiorly web and Kiorly app"]
    RW["Radiology web console"]
    DW["Dental web workspace"]
    SA["Kiorly staff app: Radiology and Dental products"]
  end
  subgraph APIS["Product APIs (Postgres, RLS, audit)"]
    RA["kiorly-radiology API"]
    DA["kiorly-dental API"]
  end
  subgraph PAT["Patients: Kiorex"]
    KX["Kiorex API"]
    PA["Kiorex patient app"]
  end
  CLN["Kiorly Clinic (referrals, system of record)"]
  RW --> RA
  DW --> DA
  SA --> RA
  SA --> DA
  CLN -- "RadiologyReferralIssued and friends" --> KX
  PA --> KX
  KX -- "bookings and results (MOCK port today)" --> RA
  KX -- "dental plan, visits, recalls (stub-tested adapter)" --> DA
  DA -- "imaging request (simulated port)" --> RA
```

#### 8.2 Patient results: read-through, nothing stored on Kiorex

```mermaid
sequenceDiagram
  autonumber
  participant P as Patient app
  participant K as Kiorex API
  participant R as Radiology API
  P->>K: list my reports
  K->>R: per-centre patient token, list
  R-->>K: released and corrected reports (this patient only)
  K-->>P: list, unreachable centres named
  P->>K: open report, viewer link or share
  K->>R: same call, same patient
  R-->>K: sealed document, study token or share link
  K-->>P: document, https viewer link, expiring share link
  Note over K: audit row with ids only, no report text is stored
```

#### 8.3 What still depends on a vendor, a regulator or counsel

| Product | Item | Owner |
|---|---|---|
| Both | Kiorex Passport client for production sign-in (staff and patients); until then a dev sign-in exists outside production only | Founder, Passport owner |
| Both | Gate evidence in the control plane (Radiology marketplace gate, Dental GDN1 clinical safety review, GDN2 marketplace) | Founder, dental lead, counsel |
| Both | Real messaging provider and templates | Founder |
| Both | Penetration test, clinical safety case, native-speaker review of Arabic clinical wording | Founder, clinicians |
| Radiology | Vendor PACS, real modality and Edge DICOM listener, viewer classification for diagnostic use, legal e-signature, Google OAuth client, Arabic PDF font, payments and insurance | Vendor, regulator, counsel (`../radiology/RAD_STATUS.md` E-1 to E-14) |
| Radiology | Real adapter behind the Kiorex patient results proxy (the proxy ships with a mock port), routing of `RadiologyReportReleased` | Platform team, Passport owner (E-8) |
| Dental | Consent form wording approved by counsel per clinic, guardian-consent age, record retention, sharing with the patient app | Counsel |
| Dental | Perio thresholds, maximum image age, each clinic's sterilization policy | Dental lead, infection-control officer |
| Dental | Clinic eRx hand-off adapter, real imaging adapter to Radiology, hosting and deploy | Clinic team, radiology team, deploy session |

Sources: `../mobile/MOBILE_STATUS_AND_TESTING.md` (simulator evidence), `../radiology/RAD_STATUS.md`, `../dental/DENTAL_STATUS.md`.

---

### Related

- Architecture standards: `02_Architecture_and_Diagrams.md`, `02_Architecture_and_Diagrams.md`, `02_Architecture_and_Diagrams.md`, `02_Architecture_and_Diagrams.md` (this folder).
- Mobile sync diagram: `../mobile/APP_SYNC_MATRIX_2026-11-30.md`; simulator pass of 1 Dec: `../mobile/MOBILE_STATUS_AND_TESTING.md`.
- Phase 0 baseline, maturity and final verdict: `../phase0/README.md`, `../phase0/MATURITY_MATRIX.md`, `../phase0/FINAL_READINESS_REPORT.md` (NO-GO for an unconditional baseline; conditional GO only for the existing pilot).


---

## Part C. Governing standards


### Strategic platform architecture

_Former file: `_docs/architecture/STRATEGIC_PLATFORM_ARCHITECTURE.md`_

Version 1.1, 30 Nov 2026. The Google Docs copy in Drive was published from version 1.0 plus the same-day updates; this repository file is authoritative. Status: engineering reference. The decisions in it are Proposed ADRs (ADR-070, 074, 096) awaiting founder signature. Every statement is marked by evidence status:

- **DONE**: in code and tested.
- **PARTIAL**: started, with known gaps.
- **PLANNED**: in the backlog, not built.
- **FLAGGED**: built behind a flag that is off.
- **BLOCKED**: needs a founder decision, an external party or validation.

Companion documents:
- [Kiorly Vertical Development Golden Path](02_Architecture_and_Diagrams.md)
- [Kiorly Architecture Standards and Engineering Guardrails](02_Architecture_and_Diagrams.md)
- [Capability ownership matrix](02_Architecture_and_Diagrams.md)
- [ADR-074](../adr/ADR-074-three-layer-platform-architecture.md)
- [ADR-096](../adr/ADR-096-live-product-kvf-manifests-and-workspace-fitness.md)

#### 1. Strategy in one paragraph
Build the healthcare platform once, reuse shared capabilities across every vertical, integrate each vertical through versioned contracts, and sell each vertical on its own. Kiorly runs without Kiorex. Kiorex is an optional marketplace, acquisition and orchestration channel. The three layers are **logical**. Phase 0 keeps one deployable per product (a modular monolith) plus the Kiorex platform, and no layer adds a network hop.

#### 2. The three layers

```mermaid
flowchart TB
  subgraph CH[Presentation and integration channels]
    W1[Kiorly web apps] --- W2[Kiorly staff app] --- W3[Kiorex web and mobile] --- W4[Ops console and super admin] --- W5[Partner and HMAC APIs]
  end
  subgraph L1[Layer 1: vertical domain engines, one per vertical]
    C[Clinics Engine<br/>clinics-management] --- P[Pharmacy Engine<br/>kiorly-pharmacy] --- L[Laboratory Engine<br/>kiorly-lab] --- R[Radiology Engine<br/>kiorly-radiology] --- D[Dental Engine<br/>kiorly-radiology/packages/dental-domain]
  end
  subgraph L2[Layer 2: Kiorly Vertical Framework, libraries and contracts, no runtime service]
    K1[manifest + validator] --- K2[registry] --- K3[operating-mode resolver] --- K4[conformance suite] --- K5[scaffold CLI] --- K6[kiorex-contracts: OpenAPI, events, flag catalogue]
  end
  subgraph L3[Layer 3: shared platform engines]
    S1[Identity: Kiorex Passport] --- S2[Pay: Kiorex Pay] --- S3[Flags and entitlements: control plane + kernel] --- S4[Notifications] --- S5[Marketplace integration] --- S6[Patient identity: kiorex-patient-identity] --- S7[eRx core: kiorex-erx-core] --- S8[Audit, documents, analytics, AI gateway]
  end
  CH --> L1
  L1 -->|typed ports, versioned contracts| L2
  L1 -->|HMAC REST + outbox events| L3
  L2 -.->|describes, validates; never calls| L3
```

| Layer | What it is in code | Status |
|---|---|---|
| L1 Clinics | `clinics-management` (NestJS + Prisma), deployed on kx-test with one real organization | DONE, BETA |
| L1 Pharmacy | `kiorly-pharmacy` | DONE, BUILD (not deployed) |
| L1 Laboratory | `kiorly-lab` (api, gateway, web) | DONE, BUILD |
| L1 Radiology | `kiorly-radiology` domain and API slice | PARTIAL, BUILD |
| L1 Dental | `kiorly-radiology/packages/dental-domain`, built by the Dental session (ADR-095) | PARTIAL, BUILD |
| L2 KVF | `kiorly-radiology/packages/vertical-framework` 1.2.0 | DONE as a library |
| L2 registry | `kiorex-v2/platform/registry` (all Phase 0 verticals) | DONE |
| L2 contracts | `kiorex-contracts` 1.20.0 (with a compatibility gate against the previous release) | DONE |
| L3 engines | See the [ownership matrix](02_Architecture_and_Diagrams.md) | PARTIAL: duplication recorded as G-01 and G-02 |

#### 3. System context

```mermaid
flowchart LR
  Pt[Patient] --> KX[Kiorex<br/>marketplace, Pay, vault]
  Prov[Provider staff] --> KY[Kiorly products<br/>Clinic, Pharmacy, Lab, Radiology, Dental]
  Ops[Kiorex ops and super admin] --> KX
  KX <-->|HMAC REST + signed webhooks, outbox| KY
  KX --> PSP[PSPs: Paymob, Fawry, InstaPay<br/>mock until go-live]
  KX --> MSG[WhatsApp, SMS, email<br/>mock until go-live]
  KY --> Dev[Analyzers, modalities<br/>via Lab gateway and edge gateway]
  KX --> IdP[Kiorex Passport OIDC]
  KY --> IdP
```

#### 4. Container and deployment view (Phase 0)
- **One deployable per product.** Each runs as an API container, a web build and a worker inside the same process, with its own PostgreSQL database. The fitness test checks the separate databases (DONE).
- **Gateway agents:** Lab gateway and the Radiology edge gateway are separate agents at the provider site. They connect outbound only (ADR-091).
- **Infrastructure as code:** OpenTofu with one switch, `provider_name = aws | huawei`. Modules: `network`, `compute_host`, `database`, `static_site`, `cdn_api_edge`, `secrets`, `monitoring_alarms`, `budget_alarm`, `container_registry`. Environments:
  - kx-test: AWS.
  - kx-pilot: AWS.
  - kx-pro: Huawei, Egypt.

  Nothing has been applied (`infra/tofu/README.md`). BLOCKED on the founder.
- **Service extraction criteria (ADR-074):** extract a module only when one of these is evidenced by measurement:
  - independent scaling;
  - security isolation;
  - failure isolation;
  - a specialised runtime;
  - separate team ownership;
  - an independent release cadence.

  Today's candidates are the imaging data plane (Orthanc) and AI inference. Nothing else qualifies.

#### 5. Dependency direction (enforced)

| Rule | Check | Status |
|---|---|---|
| KVF imports no vertical | `kiorly-radiology/test/architecture.test.ts` | DONE |
| Verticals import only themselves, KVF and published packages | same, plus `platform/test/fitness.test.ts` (all repos) | DONE |
| No relative import escapes a product repo | `fitness.test.ts` | DONE, mutation-checked |
| No product names another product's database | `fitness.test.ts` | DONE, mutation-checked |
| `@aws-sdk` only in `src/platform/adapters` | `fitness.test.ts` | DONE, mutation-checked |
| No import cycles | radiology `architecture.test.ts` (KVF packages: zero); `fitness.test.ts` ratchet per product | DONE as a ratchet (mutation-checked). Baseline files in cycles: Clinic 4, Kiorex platform 69 (one tangled cluster), Passport 2, Lab 0, Pharmacy 0. A count may go down, never up |
| Breaking API or event changes | `platform/test/contracts-compat.test.ts` compares HEAD with the previous release tag (removed path, method, operationId, schema, property, enum value or event; type change; newly required). Plus per-release `kiorex-contracts` tests; majors pinned at 1 | DONE. 1.18.0 to 1.20.0 is additive |

#### 6. Organisation hierarchy and operating modes
There are two independent dimensions, resolved by one function, `resolveOperatingMode`:
- **Structure:** independent organisation or integrated department.
- **Kiorex:** connected or disconnected.

```mermaid
flowchart TB
  Org[Organisation = tenant] --> Br[Branch] --> Dep[Department: clinic, pharmacy, lab, radiology, dental]
  Dep --> Svc[Service]
  Org -. marketplace switch .-> MS{acceptNew}
  Br -. switch .-> MS
  Dep -. switch .-> MS
  Svc -. switch .-> MS
  MS -->|all on + Kiorex connected + reachable + vertical flag| Mkt[Marketplace active]
```

- **Most restrictive switch wins.** Switching off stops new marketplace intake only. It keeps existing appointments, unsettled money, audit records and clinical obligations, and patients are notified (the `IN_FLIGHT` policy). DONE in the resolver and conformance.
- **Kiorex outage pauses new marketplace intake only.** It never removes an internal capability. Every Phase 0 manifest is checked for this (67 checks per vertical).
- **The section 8 hospital example is a test:** clinic connected, pharmacy disconnected, lab connected, radiology connected. Under one organisation each resolves independently, with the patient registry and billing shared through the host (`platform/test/registry.test.ts`). DONE at the resolver level.
- **Department is an attribute, not a tenant.** A department model exists in no product yet (R-P0-2). PLANNED.

#### 7. Data ownership

| Entity | Owner | Others hold |
|---|---|---|
| Appointment (authoritative slot) | Clinic (ADR-005) | Kiorex holds plus a reference |
| Clinical encounter | Clinic | Hashes and ids in events |
| Prescription | Clinic issues; eRx core verifies | Pharmacy: dispensing record |
| Lab order, specimen, result | Lab | Clinic: order reference plus released result share |
| Imaging exam and report | Radiology | Clinic: referral reference |
| Dental chart and treatment plan | Dental | Not published yet |
| Payment, ledger, settlement | Kiorex Pay; PSP vendor formats in `@kiorex/pay-contract/psp-vendors` (0.2.0) | Products: payment references. Lab and Pharmacy consume the shared vendor formats (G-01 step 1 done); Clinic and Kiorex still have their own |
| Person identity | Kiorex Passport and `kiorex-patient-identity` | Product registries keep their own records, matched by opaque key |

- Events carry ids, hashes and closed codes, never PHI. Checked for Radiology events (fitness) and for contracts (contract tests).
- Cross-organisation sharing goes through consent records and signed share links (Clinic record share, Lab result share). It is audited.

#### 8. Tenant isolation and security
- **Database isolation:** every product has its own database. PostgreSQL row-level security is used only by the Radiology and Dental API slices (`apps/api/migrations/001_init.sql`, `apps/dental-api/migrations/001_init.sql`). Clinic, Pharmacy, Lab and Kiorex filter by tenant in application code: a grep on 30 Nov found no `CREATE POLICY` in them. Adding RLS as defence in depth in the live products is PLANNED and needs FD-R09.
- **Tests:** every database-owning product has tenant-isolation and authorization tests. The fitness check confirms presence only; it doesn't measure coverage.
- **Authorization:** Lab and Pharmacy check fine-grained permissions. Clinic checks roles (G-04). Safety-critical permissions are locked per tenant (Pharmacy `LOCKED_PERMISSIONS`). Safety controls are never flags (ADR-025).
- **Clinical AI** defaults to DISABLED in every manifest. The validator rejects any other value, and the fitness test scans the runtime code.

#### 9. Configuration control plane
- **Flags:** the flag catalogue lives in `kiorex-contracts`. Evaluation runs in the Kiorex control plane at global, market and organisation scope, and products consume a signed snapshot. Launch-locked flags need gate evidence (ADR-024). DONE.
- **KVF 1.1 binding:** a manifest names its catalogue keys, so there is one naming scheme. DONE.
- **Branch, department and service switches** are typed in the resolver. Persistence in products is PLANNED.
- **Config versioning, maker-checker and rollback** for vertical configuration is PLANNED (A-P1-4).

#### 10. SDK (KVF)
KVF contains:
- the manifest and validator (37 rule codes);
- the registry (dependency order, cycles, event collisions);
- the operating-mode resolver;
- the conformance suite;
- the scaffold CLI;
- since 1.2, the state-machine, charting, plans and work-order primitives contributed by Dental.

It lives inside `kiorly-radiology`, and extracting it to its own repo is PLANNED. KVF is consumed by relative workspace imports. It is not yet a published package.

#### 11. Architecture KPIs (baseline 30 Nov 2026, `node platform/kpi/baseline.ts`)

| KPI | Baseline |
|---|---|
| Verticals with a validated manifest | 5 of 5 Phase 0 verticals in the registry (Clinic, Pharmacy, Lab, Radiology, Dental), plus the reference vertical; each passes 67 conformance checks |
| Capabilities consumed (of 30) | Clinic 23, Pharmacy 17, Lab 22, Radiology 25, Dental 29 |
| Shared capabilities implemented more than once | PSP vendor adapters: was 4 repos (329 lines), now 2 (Clinic, Kiorex platform; 197 lines) after G-01 step 1 |
| | Flag client in 3 repos (719 lines) |
| | Outbox in 4 repos (543 lines) |
| | Audit in 3 repos (379 lines) |
| | Kernel adapter in 2 repos (346 lines) |
| Architecture rule violations | 0 new; known ones listed by gap id |
| Scaffold for a new vertical | 4 files, 61 lines |
| Existing modules changed to register a vertical | 0 |
| Infrastructure cost, lead time, regression rate, reliability, marketplace integration time | Not measured: no evidence yet |

#### 12. Final architecture review (30 Nov 2026)

**Keep:**
- Modular monolith per product.
- KVF as a library with no runtime service.
- Contracts as the only coupling.
- One resolver for all operating modes.

**Unnecessary complexity avoided:**
- No service per shared engine.
- No dynamic plugin loader.
- No rules in the database.
- No renaming of working engines.

**Real problems, in priority order:**
1. **G-01 payment-provider duplication.** Step 1 is done: Lab and Pharmacy now use `@kiorex/pay-contract/psp-vendors` 0.2.0, with tests unchanged (412 and 340 green). Step 2 is open: Clinic and the Kiorex platform still have their own differently shaped adapters, which need adapter work. Both products are deployed. The messaging vendor copies (WhatsApp, SES, Twilio, push and the AWS signer, byte-identical in Lab and Pharmacy) belong to the Notification engine, as G-01b.
2. **G-02 plumbing copies.** Each fix has to be made 3 or 4 times. Extract one package at a time.
3. **KVF lives inside the Radiology repo.** Two verticals (Radiology and Dental) and the workspace registry now depend on it, so extract it to its own repo and package once Dental's 1.2 work settles.
4. **Contract diff gate and cycle check: done** (A-P0-3b). The Kiorex platform's 69-file import cluster is the largest coupling hotspot, so break it before extracting any module from that monolith.
5. **Single points of failure:** the Kiorex control plane is already fail-static (cached snapshot). There is a single host per environment in kx-test by design (cost), with no HA until kx-pro.
6. **Developer experience:** the registry, conformance, fitness and contract checks run in about 4 s with no dependencies. Keep them that fast.

#### 13. Roadmap
- **A-P0 (done 30 Nov):**
  - ADR-074;
  - ownership matrix;
  - fitness checks for all repos;
  - KPI baseline;
  - manifests for the live products;
  - guardrail pointers in agent files.
- **A-P1, with FD-R09:**
  - G-01 Pay vendor extraction;
  - G-02 shared plumbing packages;
  - manifests moved into product repos;
  - Clinic permission catalogue (G-04);
  - re-homing shared flags (G-03);
  - one marketplace integration contract (A-P1-2);
  - configuration control plane (A-P1-4);
  - shared app shell and dynamic navigation (A-P1-5);
  - KVF extracted to its own repo.
- **BLOCKED:**
  - CI: the `WORKSPACE_READ_TOKEN` secret cannot read `kiorly-radiology`, `kiorex-patient-identity` or `kiorex-erx-core`. The founder must add them to the fine-grained token; until then `architecture.yml` fails at checkout;
  - Editing the existing KX PDFs in Drive: no Docs editor connector, and PDFs are not editable. These documents are published as new Google Docs in `03 — Technical Documents/Kiorly Platform Architecture (three layers, 30 Nov 2026)`;
  - infrastructure apply;
  - clinical and regulatory validation.


### Capability ownership matrix

_Former file: `_docs/architecture/CAPABILITY_OWNERSHIP_MATRIX.md`_

Date 30 Nov 2026. "Authoritative today" is what I verified in code or docs (path); "NV" means documented but not read in code by me. Duplication column is what exists beyond the authority. Nothing is consolidated by this document; consolidation items are in `_docs/radiology/RAD_STATUS.md` section 4 and ADR-096 (G-01 to G-08). Duplicate counts are re-measured by `node platform/kpi/baseline.ts`.

| Capability | Authoritative today | Duplication or gap | Direction |
|---|---|---|---|
| Identity and access | Kiorex Passport (`kiorex-account`, OIDC); per-product RBAC and scope-of-practice (Clinic ADR-029) | Per-product auth modules (Lab 1228 and Pharmacy 1272 non-test lines) | Keep Passport authority; share authorization helper later |
| Organization and tenant | Per-product tenant models; `Organization.edition` (Clinic) | No group, no department; Branch only in Pharmacy | Extend: department and group as attributes of an organization (R-P0-2) |
| Patient | Per-product patient registries; Passport patient identity; `kiorex-patient-identity` (shared matching and onboarding library, Patient Identity session) | Separate registries per product by design | Keep separate stores; shared matching contract and opaque `patientKey`; integrated departments use the host registry |
| Referral | eRx pattern in Clinic; Lab report verification v2 (ADR-064) | Pattern repeated per product | One contract family in `kiorex-contracts`; shared verify host (Lab D-L03) |
| Order | Clinic `ClinicalOrder`; Lab orders; Pharmacy prescriptions | Three order shapes | Generic order reference only; domain keeps its own order |
| Booking and resources | Clinic appointments (ADR-005); Kiorex holds | Lab reception appointments; radiology slot rules new | Reuse Clinic/Kiorex contracts; no fourth scheduler (R-P0-4) |
| Inventory | Pharmacy and Lab inventory modules | Two implementations | Candidate to consolidate (A-P1-3), not now |
| Equipment | Lab quality and analyzers; radiology availability rules new | Lab only | Shared equipment contract (A-P1-3) |
| Pay | Kiorex Pay (`kiorex-platform/apps/api/src/pay`, `@kiorex/pay-contract`) | **G-01 (ADR-096, measured 30 Nov):** Paymob and Fawry vendor adapters (intention or checkout, webhook HMAC, refund) in 4 repos, 329 non-test lines. `kiorly-lab` and `kiorly-pharmacy` `providers/vendors/{paymob,fawry}.ts` are byte-identical. Clinic also has its own gateway channel config for front-desk payments | Single authority stays Pay. **Step 1 done 30 Nov:** Lab and Pharmacy import `@kiorex/pay-contract/psp-vendors` 0.2.0. Step 2: move Clinic and Kiorex onto it (adapter work, both deployed). Messaging vendors go to the Notification engine (G-01b) |
| Billing and finance | Per-product invoices (Clinic billing, Lab business module) | Per product | Keep; export only (ADR-011) |
| Insurance | None | Gap | Port defined (Radiology `InsuranceEngine`), build Phase 1 |
| Notifications | KX-24 adapters (Kiorex, Clinic messaging) | Per-product senders (NV) | Keep adapters; shared template contract |
| Documents and consent | Per-product documents and consent models; KX-25 retention | Per product (NV) | Keep; shared retention policy contract |
| Marketplace integration | `kiorex-platform` modules (pharmacy, lab, channels, partners) plus per-product integration modules (Lab 822 non-test lines) | Per-product connect wizard and front door | KVF marketplace decision plus one contract shape (A-P1-2) |
| Subscription and entitlement | Per-product `kernel-adapter` (Lab 180, Pharmacy 234) | Per product | Keep; KVF reads entitlement keys via manifest |
| Analytics | Per-product analytics modules; growth definitions KX-32 | Per product | Keep; shared KPI definition doc |
| AI orchestration | Per-product AI gateway pattern (KX-11); Kiorex gateway | Per product | Keep; flags and manifest rule force DISABLED for clinical AI |
| Audit and compliance | Per-product audit (Lab 80, Pharmacy 76 lines) | Per product | Keep; shared audit event shape later |
| Prescription verification | `kiorex-erx-core` (own repo, founder decision 30 Nov) | Clinic issues; Pharmacy verifies | Keep one verifier; Dental and future verticals issue through the same lifecycle |


### Architecture standards and guardrails

_Former file: `_docs/architecture/ARCHITECTURE_STANDARDS_AND_GUARDRAILS.md`_

Date 30 Nov 2026 (enforcement updated the same day by ADR-096). Status: engineering proposal pending founder signature (ADR-074, ADR-096). Applies to every vertical and every AI coding agent. Companion documents: [Strategic Platform Architecture](02_Architecture_and_Diagrams.md) and [Golden Path](02_Architecture_and_Diagrams.md).

Run every workspace check with `cd kiorex-v2/platform && npm test` (about 2 s, no dependencies). CI runs it as `.github/workflows/architecture.yml`.

#### Rules (R) and how each is enforced

| Id | Rule | Enforcement today |
|---|---|---|
| R1 | Layer direction: domain engine to KVF and ports; KVF and shared engines never import a vertical | `kiorly-radiology/test/architecture.test.ts` (KVF and vertical packages); `platform/test/fitness.test.ts`: no relative import escapes a product repo, and cross-product imports are limited to published contract and kernel packages (all repos) |
| R2 | No cross-vertical database access; talk by versioned contracts and events | `platform/test/fitness.test.ts`: no product names another product's database, and each `.env.example` uses its own DB (all repos, mutation-checked) |
| R3 | One authoritative implementation per shared capability | `02_Architecture_and_Diagrams.md`; the KPI baseline (`platform/kpi/baseline.ts`) counts duplicate implementations. Known: G-01 (PSP vendors in 4 repos) and G-02 (ADR-096) |
| R4 | Every vertical has a validated manifest and passes `runConformance` for all four operating modes | `platform/test/registry.test.ts`: all Phase 0 verticals pass conformance (67 checks each); `fitness.test.ts`: every vertical repo has a registered manifest; drift against the flag catalogue and event index fails |
| R5 | Kiorex is optional: its outage never removes an internal capability | Conformance suite |
| R6 | Marketplace connectivity needs organization, branch, department and service switches; disabling keeps in-flight work | KVF resolver tests |
| R7 | Clinical safety: software flags, credentialed humans decide; no automatic clearance, signing or prescribing; clinical AI default DISABLED | Validator, domain tests, `fitness.test.ts` (no runtime code enables clinical AI) |
| R8 | Payment state never gates clinical state | Domain tests (`canStartExamination`) |
| R9 | No PHI in events, logs or analytics | Event builder rejects PHI keys; fitness test on contracts |
| R10 | No tax-authority integration (ADR-011) | `fitness.test.ts` scans every product's runtime source; existing per-repo `no-tax-authority` tests |
| R11 | Contracts are additive; breaking a published contract needs a founder decision | `kiorex-contracts` tests; `fitness.test.ts` keeps every product on contracts major 1. `platform/test/contracts-compat.test.ts` fails on any breaking change against the previous release tag |
| R12 | Never claim device, clinical or regulatory validation not evidenced; manifests cannot set HARDWARE_VALIDATED | Validator |
| R13 | Logical layers are not services; extract by the criteria in ADR-074 only | ADR review |
| R14 | Exceptions to any rule need an ADR | `fitness.test.ts`: ADR numbers unique; known violations are listed by gap id in the tests, so a new one fails. An automatic "significant change without an ADR" check is not built |

#### Instructions for AI coding agents
Before adding a vertical or capability: read ADR-070 to ADR-074 and `_docs/radiology/RAD_PRODUCT_ARCHITECTURE.md`; scaffold with the KVF CLI; consume shared engines only through ports; never add a second payment, patient, booking, notification or marketplace implementation; run `npm test` in `kiorly-radiology` and each product's own suite; list any rule you need to break and stop for an ADR. These instructions are in `kiorly-radiology/AGENTS.md`, and the workspace-root `AGENTS.md` and `CLAUDE.md` point here (A-P0-4, done 30 Nov 2026). Before finishing any change, run `cd kiorex-v2/platform && npm test`. If it fails on a rule you believe should change, stop and write an ADR (`scripts/adr-new.sh`). Never add the violation to a known-exceptions list without one.


### Golden path

_Former file: `_docs/architecture/GOLDEN_PATH.md`_

Audience: engineers and AI coding agents adding a healthcare vertical (for example Dental, Physiotherapy or Optometry). This guide covers the end-to-end path and its gates. The KVF mechanics (manifest fields, scaffold CLI, primitives) are in [`_docs/radiology/RAD_PRODUCT_ARCHITECTURE.md`](../radiology/RAD_PRODUCT_ARCHITECTURE.md). The rules are in [Architecture Standards and Engineering Guardrails](02_Architecture_and_Diagrams.md).

Worked examples:
- **Reference vertical:** `reference-physio` (SCAFFOLD, never enabled).
- **Radiology:** BUILD.
- **Dental:** BUILD, the first vertical built on this path. Measured results are in `_docs/dental/DENTAL_PRODUCT_GUIDE.md`.

#### The 15 steps and their gates

| # | Step | Command or file | Gate (must pass) |
|---|---|---|---|
| 1 | Generate the domain module | `cd kiorly-radiology && npm run scaffold -- <id> "<EN>" "<AR>" cap1,cap2` | Writes 4 files; refuses unknown capabilities; status SCAFFOLD, all flags off |
| 2 | Define the manifest | `packages/<id>-domain/src/manifest.ts` | `validateManifest` returns `[]` |
| 3 | Register the vertical | Add the import to `kiorex-v2/platform/registry/index.ts` (`PHASE0_MANIFESTS`) | `cd platform && npm test`: registry resolves, no event collision |
| 4 | Select shared capabilities | `capabilities` from `CAPABILITY_CATALOGUE` only | Validator `UNKNOWN_CAPABILITY`; a new capability needs its owner engine added to the catalogue and to the ownership matrix |
| 5 | Domain entities | Own database, additive migrations (expand, then contract) | Fitness test: no other product's DB named; your `.env.example` points at your DB |
| 6 | Domain rules | Pure package with no I/O, using the `state-machine.ts` pattern | Radiology `architecture.test.ts` rules (no DB, web or cloud SDK imports in the domain package) |
| 7 | Workflows | Typed state machines, one per concern | Domain tests |
| 8 | Permissions and entitlements | Keys namespaced `<id>.`; `<id>.access` required | Validator; navigation and widgets must reference declared permissions |
| 9 | Vertical UI | Navigation entries and the shared shell; staff app module (no new app) | EN/AR, RTL, light and dark, axe |
| 10 | Service catalogue types | `serviceCatalogTypes`, `marketplace.serviceTypes` | Validator `SERVICE_TYPE_UNKNOWN` |
| 11 | Marketplace integration | `marketplace.eligible`, the `<id>.marketplace` flag (or a `flagBindings` entry) | Conformance: four modes, Kiorex outage, the four switches |
| 12 | External adapters | `adapters` package, behind ports, mock by default | Adapters fitness rule; `validationStatus` never `HARDWARE_VALIDATED` in a manifest |
| 13 | Standard tests | `runConformance(manifest)` in the vertical's tests; `platform` suite | Conformance passed; the workspace fitness test is green |
| 14 | Operational dashboards | `dashboardWidgets`, `reportingCapabilities` | Validator widget-permission rule |
| 15 | Deployment and activation | Flags in `kiorex-contracts/flags/catalogue.json` (additive, minor version); promote SCAFFOLD, then BUILD, BETA, GA | ADR-024 gate evidence before BETA; founder sign-off; never deploy without approval |

#### What a new vertical does NOT build
Authentication (Passport), authorization helpers, patient registration and matching (`kiorex-patient-identity`), tenant, organisation and branch management, scheduling (Clinic booking contracts), payments (Kiorex Pay), billing export, notifications (KX-24 adapters), subscriptions (kernel), marketplace plumbing, audit, observability, and deployment (`infra/tofu` modules).

**Honest exception today:** Lab and Pharmacy still carry their own copies of the flag client, outbox, audit, kernel adapter and PSP vendors (G-01 and G-02 in ADR-096). A new vertical must not copy them. It consumes the shared package once that exists, and until then it uses ports with adapters, as Radiology and Dental do.

#### Proving reuse (do not invent percentages)
- Run `node platform/kpi/baseline.ts` before and after the new vertical, and record both outputs in the vertical's metrics document.
- Count the files changed outside the new vertical's own package. The target is 0, excluding the registry line and catalogue entries.
- Mark anything unmeasured as "not measured".
