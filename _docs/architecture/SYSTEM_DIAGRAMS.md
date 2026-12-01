# Kiorex and Kiorly system diagrams (atlas, 1 Dec 2026)

One place for the eight diagrams people ask for most. Each diagram names its source documents; the source documents win if they disagree with this page. Mermaid renders on GitHub and in the PDF pipeline (`_docs/pdf`).

**Nothing here is deployed by this page, and nothing here claims a vendor, regulator or legal approval.** Every box carries one of the status labels below.

## Status legend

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

## 1. System overview

Sources: `KX-08_Target_Architecture_and_Repositories.md`, `architecture/STRATEGIC_PLATFORM_ARCHITECTURE.md`, `phase0/MATURITY_MATRIX.md`, `LLM_HANDOFF.md` section 11.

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

## 2. eRx flow with signing and trust levels

Sources: `erx/ERX_SIGNING_RUNBOOK.md`, `erx/ERX_BACKLOG.md`, ADR-066, `LLM_HANDOFF.md` sections 33 to 38 and 40, `kiorex-erx-core/README.md`.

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

## 3. Laboratory referral and result flow

Sources: `lab/LAB_FINAL_REPORT.md`, `lab/LAB_ARCHITECTURE.md`, `lab/LAB_GATEWAY.md`, `lab/LAB_FHIR_MAPPING.md`, ADR-064, ADR-065, ADR-093, ADR-094.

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
| Dr Ahmed gate (OFF, then WARN, then ENFORCE) | **NOT APPLIED**; a platform admin performs each step (`lab/LAB_DR_AHMED_GATE_ROLLOUT.md`) |
| Real analyzers, LOINC data licence review, legal-signature provider, pathologist, regulator | **UNVERIFIED** |

---

## 4. Radiology referral flow, PACS (DICOMweb) and Drive export

Sources: `radiology/RAD_PACS_DRIVE_INTEGRATION.md`, ADR-098, ADR-069 to ADR-075, Clinic commit `07005486` (contracts 1.19.0), `radiology/RAD_TEST_RESULTS.md`.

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

## 5. Provider configuration layer (payments, WhatsApp, bot, email, SMS)

Source: `CHANNEL_CONFIGURATION.md` (diagrams there are the detailed ones), `PROVIDER_GO_LIVE.md`, `INTEGRATION_GO_LIVE_RUNBOOK.md`, `PAYMENTS_UNIFIED_LAYER.md`.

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

## 6. Patient identity engine

Sources: `identity/PATIENT_IDENTITY_DELIVERY_REPORT.md`, `identity/PATIENT_IDENTITY_GAP_ASSESSMENT.md`, ADR-097, `kiorex-patient-identity/README.md`.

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

## 7. Environments: AWS kx-test and Huawei Egypt

Sources: `environments/ENVIRONMENT_STRATEGY.md`, `environments/PILOT_ENVIRONMENT_STRATEGY.md`, `KX_TEST_COST_RIGHTSIZING_PLAN.md`, `AWS_DEV_ENV_PLAN.md`, founder decision of 30 Nov 2026 (kx-test is AWS, the Egypt launch is Huawei), `LAUNCH_PREPARATION_GUIDE.md` section 0.

```mermaid
flowchart TB
  subgraph Code["Same code, same contracts, cloud-agnostic ports"]
    SS["SecretStore port"]
    KS["Signer port (KMS)"]
    ST["Object storage, queue, SMTP, HTTPS only"]
  end
  subgraph AWS["AWS kx-test (test plane, eu-central-1) EXISTS"]
    A1["Clinic live: one designated real organisation<br/>(Dr Ahmed Shall, do not touch)"]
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

## 8. Radiology and Dental as production products, and the patient results path

Radiology (RM) and Dental (DM) are built as production products, not experiments: a Postgres-backed API with row level security, audit, idempotency and fail-closed production mode, a web workspace (EN and AR, light and dark, axe-checked), a staff app module, and a patient-app path. They stay behind flags that default OFF because the founder's Phase 0 verdict is NO-GO (gates F and G not passed) and because the items in the table below need a vendor, a regulator or counsel. "Production product" here describes the build; it is not a launch approval and nothing is deployed.

Each product has the full diagram set (architecture, sequence, state machines, ER, deployment, swimlane) in its own document; every block was rendered with the Mermaid CLI on 1 Dec 2026 to check that it parses:

| Product | Diagram set | Product guide |
|---|---|---|
| Radiology | `../radiology/RAD_PRODUCT_ARCHITECTURE.md` (7 diagrams) | `../radiology/RAD_RUNBOOKS.md`, `../radiology/RAD_COMPLETION_REPORT.md` |
| Dental | `../dental/DENTAL_DIAGRAMS.md` (8 diagrams) | `../dental/DENTAL_PRODUCT_GUIDE.md`, `../dental/DENTAL_COMPLETION_REPORT.md` |

### 8.1 Where each product reaches people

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

### 8.2 Patient results: read-through, nothing stored on Kiorex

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

### 8.3 What still depends on a vendor, a regulator or counsel

| Product | Item | Owner |
|---|---|---|
| Both | Kiorex Passport client for production sign-in (staff and patients); until then a dev sign-in exists outside production only | Founder, Passport owner |
| Both | Gate evidence in the control plane (Radiology marketplace gate, Dental GDN1 clinical safety review, GDN2 marketplace) | Founder, dental lead, counsel |
| Both | Real messaging provider and templates | Founder |
| Both | Penetration test, clinical safety case, native-speaker review of Arabic clinical wording | Founder, clinicians |
| Radiology | Vendor PACS, real modality and Edge DICOM listener, viewer classification for diagnostic use, legal e-signature, Google OAuth client, Arabic PDF font, payments and insurance | Vendor, regulator, counsel (`../radiology/RAD_EXTERNAL_ITEMS.md` E-1 to E-14) |
| Radiology | Real adapter behind the Kiorex patient results proxy (the proxy ships with a mock port), routing of `RadiologyReportReleased` | Platform team, Passport owner (E-8) |
| Dental | Consent form wording approved by counsel per clinic, guardian-consent age, record retention, sharing with the patient app | Counsel |
| Dental | Perio thresholds, maximum image age, each clinic's sterilization policy | Dental lead, infection-control officer |
| Dental | Clinic eRx hand-off adapter, real imaging adapter to Radiology, hosting and deploy | Clinic team, radiology team, deploy session |

Sources: `../mobile/APP_SYNC_MATRIX_2026-12-01.md` (simulator evidence), `../radiology/RAD_COMPLETION_REPORT.md`, `../dental/DENTAL_COMPLETION_REPORT.md`.

---

## Related

- Architecture standards: `ARCHITECTURE_STANDARDS_AND_GUARDRAILS.md`, `CAPABILITY_OWNERSHIP_MATRIX.md`, `GOLDEN_PATH.md`, `STRATEGIC_PLATFORM_ARCHITECTURE.md` (this folder).
- Mobile sync diagram: `../mobile/APP_SYNC_MATRIX_2026-11-30.md`; simulator pass of 1 Dec: `../mobile/APP_SYNC_MATRIX_2026-12-01.md`.
- Phase 0 baseline, maturity and final verdict: `../phase0/README.md`, `../phase0/MATURITY_MATRIX.md`, `../phase0/FINAL_READINESS_REPORT.md` (NO-GO for an unconditional baseline; conditional GO only for the existing pilot).
