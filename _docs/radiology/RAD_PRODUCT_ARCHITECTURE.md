# Kiorly Radiology: product architecture and diagrams (1 Dec 2026)

Kiorly Radiology is the RIS (radiology information system) of the Kiorly suite: referrals, booking, scheduling, modality worklist, acquisition, quality control, reporting with sign-off, addenda and critical results, billing hooks, sharing with patients and referrers, PACS (DICOMweb) and Google Drive wiring. Repository: `kiorly-radiology` (`apps/api`, `apps/web`, `packages/*`). Status labels used below are the ones in `architecture/SYSTEM_DIAGRAMS.md`: **BUILT** (code and tests in the repo), **FIXTURE_TESTED** (against a mock or local Orthanc), **SIMULATED**, **OFF**, **UNVERIFIED** (needs a human, vendor, regulator or counsel). Nothing here is deployed.

## 1. Architecture (components)

```mermaid
flowchart TB
  subgraph Clients
    WEB["Radiology web console<br/>EN/AR, light/dark (BUILT)"]
    STAFF["Kiorly staff app<br/>com.kiorly.app (BUILT)"]
    PAT["Kiorex patient app<br/>released reports (BUILT API, app screens: see report)"]
    PUB["Public pages<br/>/app/verify.html, /app/shared.html (BUILT)"]
  end
  subgraph RM["kiorly-radiology API (Node, Postgres with RLS)"]
    HTTP["HTTP layer<br/>auth, RBAC, rate limits, CSP"]
    CORE["Clinical core<br/>referral, booking, exam, report, critical"]
    RIS["RIS services<br/>templates, peer review, sealed document,<br/>sharing, billing, MWL/MPPS, KPIs, onboarding"]
    WORK["Workers<br/>critical escalation, notifications,<br/>reminders, PACS attach-back, Drive export"]
    OBS["/healthz /readyz /metrics"]
  end
  DB[("PostgreSQL<br/>tenant RLS, audit hash chain,<br/>outbox, exclusion constraint on equipment slots")]
  subgraph Edge["Centre premises"]
    GW["Edge Gateway (core BUILT; DICOM listener UNVERIFIED)"]
    MOD["Modalities: CT, MR, US, DX (UNVERIFIED)"]
  end
  PACS["PACS over DICOMweb<br/>(Orthanc FIXTURE_TESTED; vendor UNVERIFIED)"]
  DRIVE["Google Drive<br/>(mock FIXTURE_TESTED; real OFF)"]
  KX["Kiorex platform<br/>marketplace, Passport, Pay (HMAC REST + outbox)"]
  NOTIF["Notification provider<br/>(port BUILT; provider UNVERIFIED)"]
  WEB --> HTTP
  STAFF --> HTTP
  PAT --> HTTP
  PUB --> HTTP
  HTTP --> CORE
  HTTP --> RIS
  CORE --> DB
  RIS --> DB
  WORK --> DB
  WORK --> NOTIF
  WORK --> PACS
  WORK --> DRIVE
  CORE -->|outbox events, ids only| KX
  GW -->|MWL query, MPPS| HTTP
  MOD -->|DICOM| GW
  GW -->|STOW| PACS
  WEB -->|viewer launch, read-only proxy| PACS
```

## 2. Order to report (sequence)

```mermaid
sequenceDiagram
  autonumber
  actor Dr as Referring doctor (Clinic)
  actor Rec as Reception
  participant API as Radiology API
  actor Tech as Technician
  participant GW as Edge Gateway / modality
  participant PACS as PACS
  actor Rad as Radiologist
  actor Peer as Peer reviewer
  actor Pat as Patient / referrer
  Dr->>API: issue digital referral (attested)
  Rec->>API: claim referral (patient proof), create booking
  API-->>Rec: slot reserved (exclusion constraint)
  Rec->>API: confirm, check in, confirm identity
  Rad->>API: screening decision (pregnancy, contrast, MRI safety)
  Tech->>API: schedule on machine
  GW->>API: GET modality-worklist (AE title, day)
  Tech->>API: start exam (gates: referral, identity, screening, machine, qualification)
  GW->>API: MPPS COMPLETED
  API->>API: exam ACQUIRED, charge captured (billing hook)
  GW->>PACS: STOW images
  Tech->>API: study sync, reconcile, QC pass
  Rad->>API: start report, apply template, save draft
  opt peer review required by the centre
    Rad->>API: submit for review
    Peer->>API: approve or return with comment
  end
  Rad->>API: sign (seal = SHA-256 of content)
  Rad->>API: release
  API->>API: verification code, notification queued, PACS attach-back and Drive export queued
  API-->>Pat: push (worker) and portal access
  Pat->>API: open report, sealed document, share link (consented)
  Note over API: addendum or amendment = new version, original kept
```

## 3. Study status (exam state machine)

```mermaid
stateDiagram-v2
  [*] --> AWAITING_SCREENING
  AWAITING_SCREENING --> SCREENING_HOLD: hold
  AWAITING_SCREENING --> SCREENED: clear
  AWAITING_SCREENING --> IDENTITY_HOLD: identity mismatch
  SCREENING_HOLD --> SCREENED: clear
  IDENTITY_HOLD --> AWAITING_SCREENING: resolved
  SCREENED --> SCHEDULED_ON_EQUIPMENT: schedule
  SCHEDULED_ON_EQUIPMENT --> IN_PROGRESS: start (all gates)
  SCHEDULED_ON_EQUIPMENT --> RESCHEDULE_REQUIRED: breakdown
  RESCHEDULE_REQUIRED --> SCHEDULED_ON_EQUIPMENT
  IN_PROGRESS --> ACQUIRED: complete (also MPPS)
  IN_PROGRESS --> INCOMPLETE: discontinued
  INCOMPLETE --> REPEAT_REQUIRED: repeat ordered
  REPEAT_REQUIRED --> SCHEDULED_ON_EQUIPMENT
  ACQUIRED --> IMAGES_RECEIVED: study reconciled
  ACQUIRED --> TRANSFER_FAILED: PACS outage
  TRANSFER_FAILED --> ACQUIRED: retry
  ACQUIRED --> STUDY_HOLD: patient mismatch
  STUDY_HOLD --> ACQUIRED: resolved
  IMAGES_RECEIVED --> QC_PASSED: QC pass
  IMAGES_RECEIVED --> QC_FAILED: QC fail
  QC_FAILED --> REPEAT_REQUIRED
  QC_PASSED --> [*]
```

Report version machine (one per version; amendments are new versions):

```mermaid
stateDiagram-v2
  [*] --> ASSIGNED
  ASSIGNED --> DRAFT
  DRAFT --> IN_REVIEW: submit for peer review
  IN_REVIEW --> DRAFT: returned by reviewer
  DRAFT --> SIGNED: sign (no peer review required)
  IN_REVIEW --> SIGNED: sign (after an approving review by another radiologist)
  SIGNED --> RELEASED: release
  RELEASED --> SUPERSEDED: amendment signed
  SIGNED --> ENTERED_IN_ERROR: withdraw
  RELEASED --> ENTERED_IN_ERROR: withdraw
```

## 4. Data model (ER, additive migrations 001 to 005)

```mermaid
erDiagram
  ORGANIZATION ||--o{ BRANCH : has
  BRANCH ||--o{ DEPARTMENT : has
  DEPARTMENT ||--o{ SERVICE : offers
  BRANCH ||--o{ EQUIPMENT : houses
  ORGANIZATION ||--o{ PATIENT : registers
  PATIENT ||--o{ BOOKING : books
  SERVICE ||--o{ BOOKING : for
  BOOKING ||--o| EQUIPMENT_SLOT : reserves
  EQUIPMENT ||--o{ EQUIPMENT_SLOT : "no overlap"
  BOOKING ||--o| EXAM : "becomes"
  BOOKING ||--o| PAYMENT : "mirrors Pay"
  EXAM ||--o| STUDY_REF : "reconciled with"
  EXAM ||--o| REPORT : has
  REPORT ||--|{ REPORT_VERSION : versions
  REPORT_VERSION ||--o| REPORT_VERIFICATION : "public code"
  REPORT_VERSION ||--o{ REPORT_PEER_REVIEW : reviewed
  REPORT ||--o{ REPORT_SHARE : "consented links"
  REPORT ||--o{ CRITICAL_FINDING : raises
  EXAM ||--o| CHARGE_ITEM : "billing hook"
  CHARGE_ITEM }o--o| INVOICE : "invoiced on"
  ORGANIZATION ||--o{ REPORT_TEMPLATE : owns
  EXAM ||--o{ MPPS_MESSAGE : "progress from modality"
  ORGANIZATION ||--o{ NOTIFICATION_LOG : queues
  ORGANIZATION ||--o{ AUDIT_LOG : "hash chain, append only"
  ORGANIZATION ||--o{ OUTBOX : "events, ids only"
```

Every tenant table has row level security keyed on `app.org_id`; the database role used by the API cannot update or delete the audit log.

## 5. Deployment (target; nothing deployed)

```mermaid
flowchart LR
  subgraph Internet
    U["Staff and patient apps"]
  end
  subgraph Cloud["Provider region (AWS test; Huawei Egypt for production data: founder decision)"]
    LB["TLS load balancer / WAF"]
    API1["radiology-api (2+ instances)<br/>workers on one instance"]
    PG[("PostgreSQL, PITR backups")]
    SEC["Secret store / KMS<br/>(RM_SECRETS_KEY; UNVERIFIED in prod)"]
    PRO["Prometheus scrape /metrics<br/>alert rules: ops/alerts.yml"]
  end
  subgraph Centre["Imaging centre (private network)"]
    EG["Edge Gateway<br/>outbound only"]
    MD["Modalities"]
    OR["PACS (vendor or Orthanc)"]
  end
  U --> LB --> API1 --> PG
  API1 --> SEC
  PRO --> API1
  EG -->|HTTPS, outbound| LB
  MD --- EG
  MD --> OR
  EG --> OR
  API1 -->|DICOMweb, TLS or mTLS, secret refs| OR
```

DICOM is never exposed to the internet: the gateway dials out; the API reaches the PACS only through a configured DICOMweb endpoint with credentials held as secret references.

## 6. Swimlane (who does what, from order to released report)

```mermaid
flowchart LR
  subgraph Doctor
    D1["Issue referral"]
  end
  subgraph Reception
    R1["Claim referral and book"] --> R2["Check in, confirm identity"] --> R9["Record payment (never gates care)"]
  end
  subgraph Radiologist
    X1["Screening decision"] --> X5["Report from template"] --> X6["Sign"] --> X7["Release"]
    X8["Raise critical result"]
  end
  subgraph Technician
    T1["Schedule on machine"] --> T2["Start exam"] --> T3["Acquire, MPPS"] --> T4["Images, QC"]
  end
  subgraph Peer["Peer reviewer"]
    P1["Approve or return"]
  end
  subgraph System
    S1["Worklist to modality"] --> S2["Charge captured"] --> S3["Seal, verification code"] --> S4["Notify patient, attach to PACS, export to Drive"]
    S5["Escalate unacknowledged critical result"]
  end
  subgraph Patient
    A1["Open report, share with consent"]
  end
  D1 --> R1 --> X1 --> T1
  T1 -.-> S1
  T3 -.-> S2
  T4 --> X5
  X5 -.-> P1
  P1 --> X6
  X7 --> S3 --> S4 --> A1
  X8 -.-> S5
```

## 7. What the code guarantees (and the tests that prove it)

| Guarantee | Where | Proof |
|---|---|---|
| A tenant cannot see another tenant's data | RLS on every table, `db.tenant()` | `security.e2e`, `ris.e2e` (read models), HTTP 404 for other tenants |
| A signed report is immutable; changes are new versions | `reporting.ts`, `report_versions` | `ris.e2e` sealed document and tamper tests |
| Peer review cannot be skipped or self-approved | `signReportApi` DB check, `reviewReport` | `ris.e2e` peer review |
| Public verification reveals no content | `verifyReportPublic` | `ris.e2e`, `web-ris.e2e` (browser) |
| Sharing needs consent, expires, can be revoked, leaves a trail | `report_shares`, audit | `ris.e2e` sharing |
| Billing never gates a clinical step; one charge per exam | `captureCharge` | `ris.e2e` billing |
| MPPS cannot start an exam past the safety gates | `applyMpps` | `ris.e2e` MWL and MPPS |
| Critical results escalate and never silently end | `escalationTick`, worker | `resilience.e2e`, `ris.e2e` KPIs |
| Accessible in EN and AR (RTL), light and dark, phone | `apps/web/public` | `web-ris.e2e`, `web-schedule.e2e`, `web-axe.e2e` (axe-core) |

## 8. Patient app: released reports and images (BUILT 1 Dec 2026, mock port only)

Radiology side (all tested): `GET /v1/me/reports/list`, `GET /v1/me/reports/:id`, `GET /v1/me/reports/:id/document`, `POST /v1/me/reports/:id/images` (five-minute, study-bound, read-only token, only when the centre set `release_policy.patientImages`), `POST /v1/me/reports/:id/share`. A patient token carries `role=PATIENT` and `patientKey`; every query is scoped to that key and tenant; an unreleased report answers 404.

Kiorex platform side (`kiorex-platform`, commit `d8bc4bd` on main, `apps/api/src/imaging`): a **read-through proxy**. Report content is never stored, only ids and an audit row (no clinical text) are written.

| Route | Behaviour |
|---|---|
| `GET /me/imaging/reports` | Released and corrected reports across the centres where the patient has a non-cancelled booking. One unreachable centre is listed in `unavailable`, the others still show |
| `GET /me/imaging/reports/:facilityId/:reportId` | The sealed document as data plus `imagesAvailable`. A centre the patient never booked at, another patient's report and an unreleased report all answer the same 404 |
| `POST .../images` | Viewer link from the centre; only `https` links are passed on; `forReviewOnly: true`; `409 IMAGES_NOT_OFFERED` when the centre does not offer images |
| `POST .../share` | Audience `REFERRER` or `THIRD_PARTY`, 1 to 168 hours, consent recorded by the centre, link returned once |

Patient app (`kiorex-platform/apps/mobile`): Imaging, My results (list, newest first, corrected reports marked), report view (impression, findings, technique, signer, public verification code, Arabic documents right to left, corrected-report warning, viewer button, share sheet), EN and AR. Run on the iOS simulator in fixture mode on 1 Dec 2026 (`_docs/mobile/APP_SYNC_MATRIX_2026-12-01.md`).

```mermaid
sequenceDiagram
  autonumber
  participant P as Patient app
  participant K as Kiorex API (proxy)
  participant R as Radiology API (centre)
  P->>K: GET /me/imaging/reports
  K->>K: centres = patient's non-cancelled imaging bookings
  loop each centre
    K->>R: GET /v1/me/reports/list (patient token for that centre)
    R-->>K: released and superseded reports of this patient only
  end
  K-->>P: items plus unavailable list (nothing stored)
  P->>K: GET /me/imaging/reports/{facility}/{report}
  K->>R: GET /v1/me/reports/{id}
  R-->>K: sealed document, imagesAvailable
  K-->>P: document (audit row with ids only)
  P->>K: POST .../images
  K->>R: POST /v1/me/reports/{id}/images
  R-->>K: five minute study token
  K-->>P: https viewer link, for review only
```

Not built (needs a human or another team, see `RAD_EXTERNAL_ITEMS.md` E-8): the real adapter (the platform ships a MOCK port only), per-centre patient credential through Passport (E-5), routing of `RadiologyReportReleased` from a signed Radiology source, and the single decision on which product sends the "your report is ready" push.

## 9. HTTP surface added by the RIS completion (all behind the same authentication and RBAC)

| Area | Endpoints | Permission |
|---|---|---|
| Templates | `GET/POST /v1/templates`, `PUT /v1/templates/:id`, `POST /v1/reports/:id/apply-template` | view / admin / report |
| Peer review | `POST /v1/reports/:id/submit-review`, `POST /v1/reports/:id/review`, `GET /v1/reviews/queue`, `POST /v1/reports/:id/reassign` | report / sign / sign / admin |
| Sealed document | `GET /v1/reports/:id/document?format=json\|html\|pdf` | view |
| Public (no sign-in, rate limited) | `POST /v1/public/report-verify`, `POST /v1/public/shares/open` | none |
| Sharing | `GET/POST /v1/reports/:id/shares`, `POST /v1/shares/:id/revoke` | release |
| Patient | `GET /v1/me/reports/list`, `GET /v1/me/reports/:id`, `.../document`, `POST .../images`, `POST .../share` | patient |
| Billing | `GET /v1/billing/charges`, `POST /v1/billing/charges/:id/void`, `POST/GET /v1/billing/invoices`, `GET /v1/billing/export` | finance.view |
| Modality | `PUT /v1/equipment/:id/dicom`, `GET /v1/modality-worklist`, `POST /v1/mpps` | equipment.manage / gateway |
| Scheduling | `POST /v1/bookings/:id/reschedule`, `GET /v1/bookings?date=`, `GET /v1/catalog` | register / view |
| Operations | `GET /v1/kpis`, `GET /v1/critical`, `GET /v1/notifications/status`, `GET /v1/me`, `GET /healthz`, `/readyz`, `/metrics` | admin / view / admin / any / none / none / metrics token |
| Onboarding | `POST /v1/admin/onboard` | Kiorly administrator |
