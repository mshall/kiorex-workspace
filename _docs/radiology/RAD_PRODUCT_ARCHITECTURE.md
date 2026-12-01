# Radiology engine: architecture, PACS and Drive export, adding a vertical, AI agents

Architecture and integration design. Status: `RAD_STATUS.md`. Operations: `RAD_RUNBOOKS.md`.

> Consolidated 1 Dec 2026 from 4 documents (see `_docs/DOC_MAP.md`). Status labels in each part are unchanged; the earlier files stay in git history.

## Contents of this document

1. Kiorly Radiology: product architecture and diagrams (1 Dec 2026)
2. Radiology: PACS (DICOMweb) and Google Drive export
3. How to Add a New Healthcare Vertical to Kiorly
4. Radiology AI agents: roadmap mapping (status: design only, nothing built, everything DISABLED)

---

## Kiorly Radiology: product architecture and diagrams (1 Dec 2026)

_Former file: `_docs/radiology/RAD_PRODUCT_ARCHITECTURE.md`_

Kiorly Radiology is the RIS (radiology information system) of the Kiorly suite: referrals, booking, scheduling, modality worklist, acquisition, quality control, reporting with sign-off, addenda and critical results, billing hooks, sharing with patients and referrers, PACS (DICOMweb) and Google Drive wiring. Repository: `kiorly-radiology` (`apps/api`, `apps/web`, `packages/*`). Status labels used below are the ones in `handbook/02_Architecture_and_Diagrams.md`: **BUILT** (code and tests in the repo), **FIXTURE_TESTED** (against a mock or local Orthanc), **SIMULATED**, **OFF**, **UNVERIFIED** (needs a human, vendor, regulator or counsel). Nothing here is deployed.

### 1. Architecture (components)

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

### 2. Order to report (sequence)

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

### 3. Study status (exam state machine)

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

### 4. Data model (ER, additive migrations 001 to 005)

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

### 5. Deployment (target; nothing deployed)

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

### 6. Swimlane (who does what, from order to released report)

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

### 7. What the code guarantees (and the tests that prove it)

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

### 8. Patient app: released reports and images (BUILT 1 Dec 2026, mock port only)

Radiology side (all tested): `GET /v1/me/reports/list`, `GET /v1/me/reports/:id`, `GET /v1/me/reports/:id/document`, `POST /v1/me/reports/:id/images` (five-minute, study-bound, read-only token, only when the centre set `release_policy.patientImages`), `POST /v1/me/reports/:id/share`. A patient token carries `role=PATIENT` and `patientKey`; every query is scoped to that key and tenant; an unreleased report answers 404.

Kiorex platform side (`kiorex-platform`, commit `d8bc4bd` on main, `apps/api/src/imaging`): a **read-through proxy**. Report content is never stored, only ids and an audit row (no clinical text) are written.

| Route | Behaviour |
|---|---|
| `GET /me/imaging/reports` | Released and corrected reports across the centres where the patient has a non-cancelled booking. One unreachable centre is listed in `unavailable`, the others still show |
| `GET /me/imaging/reports/:facilityId/:reportId` | The sealed document as data plus `imagesAvailable`. A centre the patient never booked at, another patient's report and an unreleased report all answer the same 404 |
| `POST .../images` | Viewer link from the centre; only `https` links are passed on; `forReviewOnly: true`; `409 IMAGES_NOT_OFFERED` when the centre does not offer images |
| `POST .../share` | Audience `REFERRER` or `THIRD_PARTY`, 1 to 168 hours, consent recorded by the centre, link returned once |

Patient app (`kiorex-platform/apps/mobile`): Imaging, My results (list, newest first, corrected reports marked), report view (impression, findings, technique, signer, public verification code, Arabic documents right to left, corrected-report warning, viewer button, share sheet), EN and AR. Run on the iOS simulator in fixture mode on 1 Dec 2026 (`_docs/mobile/MOBILE_STATUS_AND_TESTING.md`).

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

Not built (needs a human or another team, see `RAD_STATUS.md` E-8): the real adapter (the platform ships a MOCK port only), per-centre patient credential through Passport (E-5), routing of `RadiologyReportReleased` from a signed Radiology source, and the single decision on which product sends the "your report is ready" push.

### 9. HTTP surface added by the RIS completion (all behind the same authentication and RBAC)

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

---

## Radiology: PACS (DICOMweb) and Google Drive export

_Former file: `_docs/radiology/RAD_PACS_DRIVE_INTEGRATION.md`_

Built 1 Dec 2026 (decision record: ADR-098). Code: `kiorly-radiology/packages/adapters` (protocol clients), `kiorly-radiology/apps/api` (`pacs-integration.ts`, `drive-integration.ts`, `secret-store.ts`, migration `004_pacs_drive_integrations.sql`), `kiorly-radiology/apps/web/public/integrations.js` (admin screens). Nothing is deployed. Both integrations are **off by default**: two launch-locked flags per organisation (`radiology.pacs.dicomweb`, `radiology.drive_sync`) that need gate evidence to enable, and the Drive deployment mode is `off` unless set.

### 1. Architecture

```mermaid
flowchart LR
  subgraph Browser["Admin and radiologist browser (EN/AR, RTL, light/dark)"]
    UI["Integrations workspace\n(no secret ever shown)"]
    OHIF["Viewer (OHIF-style)"]
  end
  subgraph API["kiorly-radiology API"]
    CFG["Config + consent + audit\n(flag gated, RLS per tenant)"]
    SEC[("SecretStore port\nAES-256-GCM blobs in Postgres\nKMS-backed in production")]
    PX["DICOMweb read-only proxy\n(5 min study token)"]
    Q[("Queues\npacs_attachments\ndrive_exports")]
    W["Workers: pacsTick, driveTick\nbackoff, lease, dead-letter"]
  end
  subgraph Edge["Clinic network / Edge Gateway (ADR-069)"]
    MOD["Modality"]
    MWL["MWL + MPPS SCP"]
  end
  PACS[("PACS\nDICOMweb: QIDO / WADO / STOW")]
  GD[("Tenant's Google Drive\nscope drive.file")]
  UI --> CFG --> SEC
  OHIF -->|"Bearer study token"| PX -->|"HTTPS, TLS verified, optional mTLS"| PACS
  MOD -->|"C-STORE"| PACS
  MWL -.->|"worklist items, MPPS messages"| CFG
  CFG --> Q --> W
  W -->|"STOW: report as DICOM SR"| PACS
  W -->|"resumable upload"| GD
  W --> SEC
```

Cloud-agnostic: only HTTPS to the tenant's own PACS and to Google; Postgres for state. The `SecretStore` port is the only place that would change between AWS (test) and Huawei (Egypt launch).

### 2. PACS integration

#### Configuration (per tenant, `PUT /v1/integrations/pacs`, permission `radiology.admin`)

```json
{
  "config": {
    "baseUrl": "https://pacs.clinic.example/dicom-web",
    "auth": { "type": "basic", "usernameRef": "secret://pacs-user", "passwordRef": "secret://pacs-password" },
    "tls": { "caRef": "secret://pacs-ca", "clientCertRef": "secret://kx-client-cert", "clientKeyRef": "secret://kx-client-key" },
    "timeoutMs": 15000,
    "viewer": { "urlTemplate": "https://viewer.clinic.example/viewer?StudyInstanceUIDs={studyUid}#token={token}" },
    "worklist": { "calledAet": "KXMWL", "callingAet": "KXGW", "host": "10.0.0.5", "port": 11112 }
  },
  "settings": { "autoAttachReports": true },
  "enabled": true
}
```

Rules enforced on save (and tested): HTTPS (loopback HTTP only if the deployment sets `RM_PACS_ALLOW_LOOPBACK_HTTP=true`); no credentials, query or fragment in the URL; every credential and TLS field must be a **reference** (`secret://name` of this tenant, or `env:KX_SECRET_NAME`); `none` auth only on loopback or with a client certificate; link-local and cloud-metadata addresses refused (also after DNS resolution); optional deployment allow-list `RM_PACS_ALLOWED_HOSTS`; enabling checks that every reference resolves and the flag is on. Secrets are stored with `PUT /v1/integrations/secrets/:name` (write-only; list returns names only; the blob is AES-256-GCM with tenant and name as authenticated data, key `RM_SECRETS_KEY`).

#### Flows

```mermaid
sequenceDiagram
  autonumber
  participant M as Modality
  participant P as PACS (DICOMweb)
  participant A as Kiorly API
  participant R as Radiologist browser
  participant V as Viewer (OHIF)
  M->>P: C-STORE images (accession from the worklist)
  R->>A: POST /exams/:id/pacs/sync
  A->>P: QIDO-RS studies?AccessionNumber=
  A->>A: reconcile patient + accession (STUDY_HOLD on mismatch)
  A-->>R: study linked, exam IMAGES_RECEIVED
  R->>A: POST /exams/:id/viewer-launch
  A-->>R: viewer URL (UIDs + token in fragment), dicomwebRoot
  R->>V: open URL
  V->>A: GET /v1/dicomweb/studies/{uid}/... (Bearer study token)
  A->>P: same GET with server-held credentials
  Note over R,A: radiologist signs, releases the report
  A->>A: queue attach-back (same transaction as release)
  A->>P: STOW-RS Basic Text SR into the same study
```

- **Study link**: `GET /v1/exams/:id/study` (stored link plus live series/instance counts from the archive). **Pull sync**: `POST /v1/exams/:id/pacs/sync`. A hung or down archive moves the exam to `TRANSFER_FAILED` (retry transfer), as the existing push ingest does. A patient mismatch holds the study; nothing merges automatically.
- **Push ingest** (`ingestStudy`, manual upload) uses the same per-tenant adapter when the flag and connection are on; otherwise the deployment default.
- **Viewer launch** `POST /v1/exams/:id/viewer-launch`: requires a MATCHED study. The URL contains only the Study Instance UID, the token goes in the fragment (never sent to a server log). The token is the existing image-access token (HMAC, 5 minutes, one study, one user). The proxy accepts `GET` only, only paths under that study (`metadata`, `series`, `instances`, `frames`, `rendered`, `thumbnail`), and refuses anything else with 403. The viewer is labelled "preview, not for diagnostic use" until the FD-R04 evidence exists.
- **Report attach-back** `POST /v1/reports/:id/attach-to-pacs` or automatic on release: a **DICOM Basic Text SR** (UTF-8, so Arabic is preserved; technique, findings, impression, seal hash, verified flag) stored in a new series of the **same study**, taking patient and study attributes from the archive itself so they match the images. Only a RELEASED, seal-verified version; idempotent per version; failures are retried with backoff (30 s doubling to 1 h, 8 attempts) then dead-lettered, non-retryable errors (auth, rejection) dead-letter at once; an admin requeues. An Encapsulated PDF builder (`buildEncapsulatedPdf`) exists for when the sealed PDF renderer lands.

#### Modality worklist and MPPS (design)

```mermaid
flowchart LR
  B["Booking + exam scheduled on equipment"] --> I["buildWorklistItem()\naccession, patient, modality, station AET,\nStudyInstanceUID assigned"]
  I --> F[".wl file / MWL service\n(Edge Gateway or Orthanc worklist plugin)"]
  F -->|"C-FIND SCP"| MOD["Modality"]
  MOD -->|"images carry the StudyInstanceUID + accession"| P["PACS"]
  MOD -->|"MPPS N-CREATE / N-SET"| GW["Edge Gateway (decodes)"]
  GW -->|"{status, accession, station}"| MP["mppsToExamEvent()"]
  MP -->|"IN PROGRESS = start\nCOMPLETED = complete_acquisition\nDISCONTINUED = mark_incomplete"| EX["exam state machine"]
```

DICOM network services run at the edge, never in the cloud API. This repo provides the pure parts (item builder, MPPS-to-event mapping, AE-title and modality validation) and stores the worklist AE settings in the connection config for the gateway. Gateway shell, listener, store-and-forward and mTLS remain R-P1-1.

#### Errors and what the user sees

| Code | HTTP | Meaning |
|---|---|---|
| `PACS_AUTH` | 502 | archive rejected credentials (never says which, never echoes them) |
| `PACS_TIMEOUT` | 504 | hard deadline hit (default 15 s, 0.5 to 120 s configurable) |
| `PACS_TLS` | 502 | certificate untrusted, hostname mismatch, or client certificate required |
| `PACS_UNAVAILABLE` | 503 | connect error, reset, 5xx, 429 |
| `PACS_REJECTED` / `PACS_NOT_FOUND` | 422 / 404 | archive refused, non-DICOM answer, UID invalid, not found |
| `PACS_CONFIG` | 422 | configuration not acceptable (also the SSRF guard) |
| `FEATURE_DISABLED`, `SECRETS_NOT_CONFIGURED`, `SECRET_NOT_FOUND`, `SECRET_REF_INVALID` | 409/503/422/400 | gates and references |

#### PHI rules, enforced and tested

- Log lines have a closed field set (`op`, `status`, `code`, `ms`); there is no way to attach a patient name, accession or query. Errors never include response bodies.
- Audit rows for these features carry host, auth type, hashed UID prefixes, codes and counts: no URLs with paths, no references, no secrets, no accession or names (test greps the audit trail for the sentinel patient, accession and password).
- URLs carry only UIDs (plus a fragment token). Secrets are write-only through the API.

### 3. Google Drive export

#### Consent, connect, use, disconnect

```mermaid
sequenceDiagram
  autonumber
  participant Ad as Admin (browser)
  participant A as Kiorly API
  participant G as Google OAuth (or mock)
  participant D as Google Drive (or mock)
  Ad->>A: POST /integrations/drive/connect {consent: accepted, version}
  A->>A: audit DRIVE_CONSENT_GIVEN, store single-use state + PKCE verifier (secret)
  A-->>Ad: authUrl (scope drive.file, offline, S256)
  Ad->>G: sign in and allow
  G-->>Ad: redirect /v1/integrations/drive/callback?code&state
  Ad->>A: callback
  A->>G: exchange code + verifier
  A->>A: refuse unless scope is exactly drive.file and a refresh token exists
  A->>D: create folder "Kiorly Radiology exports"
  A->>A: token stored encrypted (secret://drive-token), connection CONNECTED, audit
  A-->>Ad: redirect /app/?drive=connected
  Note over A,D: later: report released (auto or manual)
  A->>A: queue export (same transaction)
  A->>D: resumable upload, chunk by chunk, offset persisted
  Ad->>A: POST /integrations/drive/disable {reason}
  A->>G: revoke token
  A->>A: delete token secret, cancel queue, audit
```

- **Least privilege**: the only scope is `https://www.googleapis.com/auth/drive.file` (files this app creates). The client checks the granted scope is exactly that. Consequence: the app creates its own folder; choosing an existing folder would need Google Picker (not built; does not widen the scope).
- **Consent**: connect refuses unless the caller passes `consent.accepted: true` with the current `DRIVE_CONSENT_VERSION`. The consent text (EN/AR) is shown beside a mandatory checkbox. Who, when and which version is stored and audited. Reconnecting after disconnect needs a new consent.
- **Disconnect** (`POST /v1/integrations/drive/disable`, reason required): revoke at Google (best effort, outcome audited), delete the stored token, mark DISABLED, cancel queued and in-flight exports, no further network calls. Files already in Drive stay (they are the tenant's). If Google withdraws access on its side the connection becomes `AUTH_LOST`, the queue pauses, and reconnecting resumes it.
- **Token storage**: JSON `{refreshToken, accessToken, expiresAtMs}` in the SecretStore as `secret://drive-token`; never in a response, log, audit row or config row. Access tokens refresh a minute before expiry; a 401 mid-upload forces one refresh and continues.
- **What is exported**: `REPORT` = canonical JSON `{schema: "kiorly.radiology.report.v1", reportId, versionNo, kind, accession, modality, patientKey, content, seal}` from a RELEASED, seal-verified version (file `<accession>_report_v<N>.json`, no patient name anywhere); `STUDY` = a ZIP of the study's DICOM instances read from the tenant PACS (`<accession>_study.zip`; needs the PACS flag). Image bytes are buffered in memory (documented limit; streaming is a follow-up). Auto-export of each released report is an opt-in setting.
- **Queue semantics** (table `drive_exports`, unique per kind, source and version):

```mermaid
stateDiagram-v2
  [*] --> PENDING: queued (manual or on release)
  PENDING --> UPLOADING: worker claims (lease 10 min)
  UPLOADING --> DONE: file id stored
  UPLOADING --> FAILED: retryable error, backoff 30 s x 2^n or Retry-After
  FAILED --> UPLOADING: due
  UPLOADING --> UPLOADING: lease expired (crashed worker), resume from server offset
  FAILED --> DEAD: 8 attempts
  UPLOADING --> DEAD: quota, permission, rejected (no retry)
  DEAD --> PENDING: admin requeue
  PENDING --> CANCELLED: disconnect
  FAILED --> CANCELLED: disconnect
  UPLOADING --> PENDING: authorisation revoked (connection AUTH_LOST)
  DONE --> [*]
```

  Resumable upload: init with `X-Upload-Content-Length`, 256 KiB-aligned chunks (default 2 MiB), `Content-Range`, `308` plus `Range` handling, `bytes */total` status query after any interruption, restart when the session is gone or the source bytes changed (SHA-256 mismatch). `appProperties.kxExportId` plus a lookup before starting guarantees no duplicate file when an answer was lost after the file was created.
- **Test mode toggle** `RM_DRIVE_MODE`: `off` (default; `DRIVE_NOT_CONFIGURED`), `mock` (in-process mock Drive and OAuth server with auto-consent: click through locally, never reaches Google), `real` (needs `KX_SECRET_GOOGLE_CLIENT_ID` and `KX_SECRET_GOOGLE_CLIENT_SECRET`, and the redirect URI `RM_DRIVE_REDIRECT_URI` registered in the Google console; without them every connect answers `DRIVE_NOT_CONFIGURED`).

### 4. Admin screens

"Integrations" tab in the web app (`/app`): status chips (feature flag, enabled, last test), PACS form (references only), write-only secrets, test connection, disable with reason, study/viewer/attach tools, attach-back queue with retry; Drive consent block with checkbox gating the connect button, status, auto-export switch, disconnect with reason, export list with retry and progress. English and Arabic (RTL via logical CSS and `dir`), light and dark by `prefers-color-scheme`, strict CSP (no inline script or style, `textContent` only), keyboard operable, 44 px targets. A real browser test clicks the whole Drive round trip against the mock and runs axe-core (WCAG 2.1 A/AA and best-practice rules) in light, dark, Arabic light, Arabic dark and a 375 px phone viewport: zero violations. (It also fixed a real defect in the existing header: the language button's accessible name did not match its visible text.) Screenshot of the real OHIF rendering a synthetic study served by the same URL shape: `img/ohif-synthetic-ct.png`.

### 5. Audit events

`SECRET_STORED`, `SECRET_DELETED`, `PACS_CONFIG_SAVED`, `PACS_CONFIG_ENABLED`, `PACS_CONFIG_DISABLED`, `PACS_TESTED`, `STUDY_LINKED_FROM_PACS`, `VIEWER_LAUNCHED`, `PACS_ATTACH_QUEUED`, `PACS_REPORT_ATTACHED`, `PACS_ATTACH_FAILED`, `PACS_ATTACH_DEAD`, `PACS_ATTACH_REQUEUED`, `DRIVE_CONSENT_GIVEN`, `DRIVE_CONSENT_DENIED`, `DRIVE_CONNECTED`, `DRIVE_CONNECT_FAILED`, `DRIVE_DISABLED`, `DRIVE_AUTH_LOST`, `DRIVE_SETTINGS_CHANGED`, `DRIVE_EXPORT_QUEUED`, `DRIVE_EXPORT_DONE`, `DRIVE_EXPORT_RETRY`, `DRIVE_EXPORT_DEAD`, `DRIVE_EXPORT_REQUEUED`; plus the existing `TRANSFER_FAILED`, `STUDY_RECONCILIATION_FAILED`, `IMAGE_ACCESS_ISSUED`. All go through the hash-chained, append-only audit log.

### 6. Environment variables

| Variable | Purpose |
|---|---|
| `RM_SECRETS_KEY` | 32 bytes base64. Without it PACS and Drive answer `SECRETS_NOT_CONFIGURED` |
| `KX_SECRET_*` | environment-held secrets referenced as `env:KX_SECRET_*` (the only env names a tenant can reference) |
| `RM_PACS_ALLOW_LOOPBACK_HTTP` | `true` only for local development |
| `RM_PACS_ALLOWED_HOSTS` | optional comma list restricting PACS hosts |
| `RM_PUBLIC_BASE_URL` | public API base (viewer proxy root, OAuth redirect default) |
| `RM_DRIVE_MODE`, `RM_DRIVE_REDIRECT_URI` | `off`/`mock`/`real` and the registered redirect |
| `RM_WORKERS` | `off` disables the 30 s background ticks |

### 7. Evidence: what was proven

Local test PACS: `kiorly-radiology/scripts/orthanc-test-env.sh up` starts Orthanc **1.13.1** (image `orthancteam/orthanc`, digest `sha256:25738bcd…81a4cd30`; GPL-3.0, run only as a separate container) with the DICOMweb, worklist and OHIF plugins, basic auth, and a second instance with TLS and mandatory client certificates from a throw-away CA. Data is synthetic (generated by `buildSyntheticCt`; nothing downloaded).

**Proven against real Orthanc** (suite `packages/adapters/test/dicomweb-orthanc.test.ts`, run result in `RAD_STATUS.md`):
- QIDO-RS study, series and instance search, including accession search and `includefield`; WADO-RS study retrieval is byte-identical per SOP UID; metadata; STOW-RS store and per-instance failure reporting; duplicate detection; integrity check; reconciliation of patient and accession.
- Attach-back: Basic Text SR with Arabic text and Encapsulated PDF written by our encoder are accepted by Orthanc's independent parser, appear as new series (SR, DOC) in the same study, read back intact.
- Basic auth from secret references; wrong password and no credentials give `PACS_AUTH`; unreachable gives `PACS_UNAVAILABLE`; the real Orthanc frozen with `docker pause` gives `PACS_TIMEOUT` at the deadline and recovers after `unpause`; a black-hole TCP server gives `PACS_TIMEOUT`; 503, 400 and garbage bodies are classified without leaking body text.
- TLS: server verification with a pinned CA, mutual TLS with a client certificate, refusal of an untrusted CA, of a missing client certificate and of a hostname mismatch.
- A real DICOM C-FIND worklist query (Orthanc as SCU against Orthanc's worklist SCP) returns the worklist item we generated, and nothing for an unscheduled accession.
- Real OHIF (served by the Orthanc OHIF plugin) renders our synthetic study from the `?StudyInstanceUIDs=` URL shape (screenshot, headless Chromium).
- API end to end on real Orthanc (`apps/api/test/pacs-drive.e2e.test.ts`): config by reference, test connection, pull-sync of a study the "modality" pushed, viewer launch and proxy (valid, wrong study, traversal, POST, tampered, missing, expired token), release, automatic attach-back by the worker, idempotent replay, Drive export of the report and of the study ZIP (3 entries: 2 images + the attached SR), timeout and auth failures, audit trail contents without PHI.
- PHI: sentinel patient name, accession, MRN and password never appear in logs, errors, audit rows or URLs.

**Proven against the mock Drive server only** (`packages/adapters/test/drive.test.ts`, API e2e, browser test): authorisation URL shape, PKCE, code exchange, refresh, revoke, scope enforcement, resumable upload with interruption (dropped socket, answer lost after apply, lease expiry, expired token, rate limit with Retry-After, quota, permission, lost session, 5xx), idempotent re-upload, dead-letter and requeue, AUTH_LOST and reconnect, disconnect semantics, tenant isolation, single-use OAuth state, the whole UI round trip.

### 8. Not proven; needs real vendor credentials, equipment or a decision

| Item | Needs |
|---|---|
| Google OAuth and Drive behaviour | founder-provided OAuth client id and secret, a registered redirect URI, an OAuth consent screen (Google verification is required for sensitive scopes if used beyond test users; `drive.file` is non-sensitive but the app still needs the consent screen configured), then a run with a real test Google account in `RM_DRIVE_MODE=real` |
| Any vendor PACS (dcm4chee, Sectra, PostDICOM, Huawei/on-premise PACS) | the vendor's DICOMweb endpoint and a test account; vendor quirks (auth schemes, `includefield` support, multipart variants) are unknown until then |
| Real modality worklist and MPPS | a real modality or a DICOM simulator, and the Edge Gateway DICOM listener (R-P1-1); the C-FIND proof used Orthanc as the client; MPPS has unit tests only (Orthanc has no MPPS SCP) |
| Diagnostic use of the viewer | FD-R04 evidence; the UI stays labelled "preview, not for diagnostic use" |
| Large studies | image export and WADO retrieval buffer in memory (cap 512 MB); streaming and chunked ZIP are follow-ups; no performance numbers are claimed |
| Production secret store | KMS-backed `SecretStore` (AWS KMS on test, Huawei DEW in Egypt); the Postgres-blob store is real and tested but its master key is an env value |
| Sealed PDF of the report | not built (RAD backlog R-P0-3); attach-back uses the Basic Text SR; the Encapsulated PDF builder is ready |
| Data residency, DPA with Google, patient consent wording | counsel; the consent text is engineering wording, not legal advice |
| Pick an existing Drive folder | Google Picker (not built; keeps the narrow scope) |

### 9. Runbooks (added to `RAD_RUNBOOKS.md`)

9. **PACS attach-back dead-lettered.** Integrations tab, "Report attach-back queue", read the code: `PACS_AUTH` rotate the secret (`PUT /integrations/secrets/:name`) then Retry; `PACS_TLS` fix the CA or certificate; `PACS_NOT_FOUND`/`NO_STUDY` the study left the archive: re-send or sync; Retry requeues with attempts reset.
10. **Drive exports stuck.** `AUTH_LOST`: connect again (same consent flow; paused exports resume). `DRIVE_QUOTA_EXCEEDED`: free space, then Retry. `DRIVE_RATE_LIMITED`: automatic. To stop everything at once: Disconnect (reason required); it revokes and cancels.

---

## How to Add a New Healthcare Vertical to Kiorly

_Former file: `_docs/radiology/HOW_TO_ADD_A_VERTICAL.md`_

Audience: engineers and AI coding agents. Framework: `kiorly-radiology/packages/vertical-framework` (KVF 1.0.0). Worked example: `reference/reference-vertical.ts` (Home Physiotherapy, status SCAFFOLD) and the Radiology manifest `packages/radiology-domain/src/manifest.ts`.

**KVF 1.2.0 (30 Nov 2026, ADR-095):** second worked example `packages/dental-domain` (Kiorly Dental, status BUILD), with measured results in `_docs/dental/DENTAL_PRODUCT_GUIDE.md`. New reusable primitives: `state-machine.ts`, `charting.ts` (versioned, sealed chart snapshots and comparison), `plans.ts` (multi-session plans), `work-orders.ts` (external vendor work orders), plus four capabilities. Use them before writing your own. Scaffolds that request `ai-integration` now validate on generation, and internal dependencies use `"*"`.

### Steps

1. **Pick the id and capabilities.** Kebab-case id. Choose only the capabilities the vertical needs from `CAPABILITY_CATALOGUE` (`src/capabilities.ts`); each entry names the existing engine that owns it. If you need something not in the list, add it to the catalogue with its owner engine; do not build a private copy.
2. **Generate the scaffold.**
   `node packages/vertical-framework/scripts/scaffold.ts <id> "<English name>" "<Arabic name>" cap1,cap2 [outDir]`
   It writes `packages/<id>-domain/{package.json,src/manifest.ts,src/index.ts,test/conformance.test.ts}`, refuses to overwrite, rejects unknown capabilities, and always emits `status: "SCAFFOLD"` with every flag off.
3. **Fill the manifest** (`src/manifest.ts`): permissions (must start with `<id>.`), entitlements (must include `<id>.access`), flags (`<id>.enabled`, `<id>.marketplace`, plus `<id>.ai` if you consume `ai-integration`), navigation and widgets (each must reference a declared permission), service-catalogue and resource types, marketplace block (eligible only with provider verification and at least one service type), integrations (never set HARDWARE_VALIDATED here), config schemas, event contracts (PascalCase, versioned, names unique across verticals), reporting capabilities, dependencies with version ranges.
4. **Write only the domain logic.** Typed, tested modules for what is unique: state machines (reuse `state-machine.ts` pattern, one machine per concern), invariants, guards. Clinical safety rules stay in code: software may flag, a credentialed human decides.
5. **Add domain data models** with additive migrations (expand then contract), own database, no cross-product DB access.
6. **Register**: `new VerticalRegistry().register(manifest)`; `resolveOrder()` fails on missing, out-of-range or cyclic dependencies; `crossCheck()` catches event-name collisions.
7. **Connect shared engines through ports** (`ports.ts` pattern): Pay, Booking, Notification, Document, Identity, Patient, AI. Implement thin adapters; do not re-implement the engine.
8. **Marketplace**: set `marketplace.eligible`, publish service types, and gate listing with `marketplaceDecision` (org, branch, department and service switches, Kiorex flag). Disabling must keep in-flight appointments, unsettled money, audit and clinical obligations.
9. **Run the conformance suite**: `runConformance(manifest)` exercises both structures, both connectivity modes, Kiorex outage, every switch, flags off, entitlement missing. For a SCAFFOLD vertical it proves the vertical is never available. When you promote to BUILD, the full path runs.
10. **UI**: add navigation entries only; reuse the shared shell, RTL and design-system components. No new mobile app per vertical (staff app modules).
11. **Promotion**: SCAFFOLD to BUILD (flags still off, launch-locked) to BETA (named tenants) to GA needs founder gate evidence (ADR-024); never edit a manifest to claim validation.

### What is now reusable versus what each vertical still builds

Measured, not estimated (lines of TypeScript, non-test, 30 Nov 2026). Today each of Lab and Pharmacy carries its own copy of: feature-flag gate (Lab 270, Pharmacy 237), kernel/entitlement adapter (180, 234), outbox (176, 136), audit (80, 76), auth (1228, 1272), Kiorex integration (Lab 822). KVF does not remove those yet (extraction is R-P1-9 and needs FD-R09). What KVF already provides in 527 lines of source: manifest schema and validation, registry, operating-mode and marketplace resolver, scaffold and conformance. A generated scaffold is 57 lines across 4 files and passes validation on generation; the reference vertical manifest is about 60 lines. Per new vertical you still build: domain state machines and invariants, data model, services and API, UI screens, the Kiorex marketplace service type, tests. Not measured and therefore not claimed: any percentage reduction in effort.

---

## Radiology AI agents: roadmap mapping (status: design only, nothing built, everything DISABLED)

_Former file: `_docs/radiology/RAD_AI_AGENTS.md`_

Rules (enforced where noted): clinical AI default DISABLED (manifest validator, ADR-070); `radiology.ai` flag is launch-locked and needs gate evidence (tested); AI-assisted report text cannot be signed until the signing radiologist confirms review (tested); AI and service identities can never sign (tested); no autonomous diagnosis, signing or prescribing; every call goes through the existing per-product AI gateway (consent, quota, redaction, audit; KX-11); no patient data to a model without a recorded data-processing basis. Model names below are candidates for FD (budget and local-versus-cloud decision), not commitments.

| Agent | Kind | Phase | Candidate approach | Human control |
|---|---|---|---|---|
| Referral Validation Assistant | operational | 1 | rules plus small LLM to flag missing fields | suggestions only; verification stays cryptographic |
| Radiology Operations, Scheduling Optimization, Equipment Utilization, Workload Optimization | operational | 1 | rules and optimisation over aggregates, LLM for explanations | planner approves |
| Predictive Maintenance, Inventory Forecasting, Revenue Optimization | operational | 2 | statistics on aggregates | manager approves |
| Patient Preparation Assistant | patient-facing | 1 | templated instructions, LLM for plain language, clinician-approved templates | no clinical advice |
| Reporting Assistant, Structured Report Extraction, Report Translation, Previous Study Comparison (text) | clinical-adjacent | 1 | LLM over the radiologist's own text and prior reports | radiologist edits and signs; AI review confirmation required |
| Medical Dictation | clinical-adjacent | 1 | Arabic and English STT (provider decision) | radiologist reviews |
| Critical Findings Communication Assistant | clinical-adjacent | 1 | drafts the call script and tracks acknowledgements; never the only channel | escalation chain stays deterministic code |
| Patient-Friendly Report Explanation | patient-facing | 2 | LLM over released reports only | labelled as explanation, not diagnosis |
| Insurance Documentation Assistant | operational | 2 | after the insurance engine exists | staff approves |
| Image Quality Assistance, abnormality, fracture, nodule, mammography, measurement, segmentation, longitudinal comparison (pixels) | diagnostic imaging AI | 2, validated only | validated, regulator-cleared models only | **Disabled until validated, authorized and compliant; not built** |
