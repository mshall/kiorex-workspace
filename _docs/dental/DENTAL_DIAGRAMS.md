# Kiorly Dental: diagrams (1 Dec 2026)

Mermaid, rendered by GitHub and most Markdown viewers. Sources: `kiorly-radiology/packages/dental-domain`, `kiorly-radiology/apps/dental-api` (migrations `001_init.sql`, `002_practice.sql`), `apps/dental-web`, the staff app (`kiorly`, repo `kiorly`) and the patient app (`kiorex-platform/apps/mobile` and `apps/api/src/dental-care`). Where a picture and the code disagree, the code wins.

Status labels: **BUILT** (code and tests in the repo, not deployed), **FIXTURE_TESTED** (against a local stub or mock), **SIMULATED**, **OFF** (built, behind a flag that stays off until its dependency exists), **UNVERIFIED** (needs a human, vendor, regulator or counsel), **NOT BUILT**. Nothing here is deployed and nothing claims a regulatory, vendor or legal approval.

## 1. Architecture

```mermaid
flowchart TB
  subgraph Clients
    WEB["Dental web workspace<br/>(apps/dental-web, strict CSP, EN/AR RTL) BUILT"]
    STAFF["Kiorly staff app<br/>(Dental product: schedule, patients, chart, plans, notes,<br/>recalls, sterilization, lab) BUILT"]
    PAPP["Kiorex patient app<br/>(My dental care) OFF: dental.patient_app"]
  end
  subgraph Kiorex["Kiorex platform (separate product, HMAC and service plane only)"]
    KAPI["dental-care module<br/>link, read live, never stores records BUILT"]
    CP["Flag control plane<br/>(gates recorded by humans)"]
    MKT["Dental category in search<br/>OFF: dental.marketplace"]
  end
  subgraph Dental["Kiorly Dental API (Node, PostgreSQL, row level security)"]
    HTTP["HTTP layer: auth, idempotency, CSP, metrics BUILT"]
    OPS["Operations: gates, permissions, audit, outbox BUILT"]
    KDE["Dental engine (pure TypeScript)<br/>odontogram, perio, plans, appointments, notes, consents,<br/>prescription records, billing, claims, recalls, attachments BUILT"]
    KVF["Kiorly Vertical Framework<br/>(state machines, charting, work orders)"]
  end
  DB[("PostgreSQL<br/>RLS on every tenant table<br/>audit chain append-only")]
  subgraph Ports["Ports to engines that already exist"]
    IMG["ImagingPort to Radiology engine<br/>SIMULATED / OFF: dental.imaging"]
    NOTIF["NotificationPort (reminders)<br/>SIMULATED / OFF: dental.messaging"]
    ERX["PrescriptionPort to Clinic eRx<br/>NOT BUILT / OFF: dental.erx_handoff"]
    PAY["Kiorly Pay<br/>NOT WIRED: payments are recorded, not charged"]
  end
  WEB --> HTTP
  STAFF --> HTTP
  PAPP --> KAPI --> HTTP
  CP -. gate evidence .-> OPS
  MKT -. one listing per dentist .-> KAPI
  HTTP --> OPS --> KDE --> KVF
  OPS --> DB
  OPS --> IMG
  OPS --> NOTIF
  OPS --> ERX
  OPS -. outbox events (ids only) .-> KAPI
```

## 2. Sequence: plan to treatment to billing

```mermaid
sequenceDiagram
  autonumber
  actor D as Dentist
  actor P as Patient
  actor FD as Front desk
  participant API as Dental API
  participant DB as PostgreSQL
  D->>API: sign odontogram (credential VERIFIED)
  API->>DB: seal examination (immutable after signature)
  D->>API: draft plan (phases, teeth, surfaces, dependencies)
  D->>API: present plan
  P->>API: signs consent form (approved by legal review, version pinned)
  Note over API: refuses a DRAFT form, a withdrawn consent, a minor without guardian
  D->>API: accept plan (consent id)
  API->>DB: pin acceptedDigest of clinical content, emit DentalTreatmentPlanAccepted
  FD->>API: book appointment on a chair (chair, turnover, dentist conflicts)
  API->>DB: exclusion constraint on chair time, reminders queued (opt-in only)
  FD->>API: check in, seat
  D->>API: complete session (item consent, imaging, dependencies, tooth state checked)
  Note over API: payment and insurance state are IGNORED here: clinical work never waits for money
  API->>DB: plan IN_PROGRESS or COMPLETED, emit DentalTreatmentItemCompleted
  FD->>API: invoice from priced plan items (missing price refuses)
  API->>DB: item payment machine UNBILLED to INVOICED, emit DentalInvoiceIssued
  FD->>API: record payment (idempotent key)
  API->>DB: invoice PAID, item payment PAID, emit DentalPaymentRecorded
  FD->>API: claim (manual): submit, approve, settle
  Note over API: nothing is sent to an insurer, the clinic records the answer
```

## 3. State machines

Treatment plan (clinical), appointment, recall, claim. Payment and insurance per item are separate machines and never gate clinical state.

```mermaid
stateDiagram-v2
  direction LR
  state "Treatment plan (clinical)" as PL {
    [*] --> DRAFT
    DRAFT --> PRESENTED: present
    PRESENTED --> ACCEPTED: accept (consent, guardian for a minor)
    PRESENTED --> DECLINED: decline
    ACCEPTED --> IN_PROGRESS: first session
    IN_PROGRESS --> COMPLETED: last session
    DRAFT --> SUPERSEDED: revise
    PRESENTED --> SUPERSEDED: revise
    ACCEPTED --> SUPERSEDED: revise
    DRAFT --> CANCELLED: cancel
    PRESENTED --> CANCELLED: cancel
    ACCEPTED --> CANCELLED: cancel
    IN_PROGRESS --> CANCELLED: cancel
  }
```

```mermaid
stateDiagram-v2
  [*] --> BOOKED
  BOOKED --> CONFIRMED: confirm
  BOOKED --> CHECKED_IN: check in
  CONFIRMED --> CHECKED_IN: check in
  CHECKED_IN --> IN_CHAIR: seat
  IN_CHAIR --> COMPLETED: complete (dentist)
  BOOKED --> NO_SHOW: no show
  CONFIRMED --> NO_SHOW: no show
  BOOKED --> CANCELLED: cancel
  CONFIRMED --> CANCELLED: cancel
  CHECKED_IN --> CANCELLED: cancel
  BOOKED --> RESCHEDULED: reschedule (new booking, chair released)
  CONFIRMED --> RESCHEDULED: reschedule
  COMPLETED --> [*]
```

```mermaid
stateDiagram-v2
  direction LR
  state "Recall" as RC {
    [*] --> DUE
    DUE --> CONTACTED: remind (only with opt-in) or call
    CONTACTED --> CONTACTED: again
    DUE --> BOOKED: appointment booked
    CONTACTED --> BOOKED: appointment booked
    BOOKED --> DUE: appointment released
    BOOKED --> COMPLETED: visit completed
    DUE --> CANCELLED: cancel
  }
  state "Insurance claim (manual)" as CL {
    [*] --> DRAFT_C
    DRAFT_C --> SUBMITTED: submit
    SUBMITTED --> APPROVED: approve
    SUBMITTED --> PARTIALLY_APPROVED: approve part
    SUBMITTED --> DENIED: deny (reason)
    DENIED --> SUBMITTED: resubmit
    APPROVED --> PAID: settle (not above approved)
    PARTIALLY_APPROVED --> PAID: settle
  }
```

## 4. Data model (ER)

Every table carries `org_id` and has a row level security policy; the application role has no delete privilege on clinical tables and no update or delete on `audit_log`.

```mermaid
erDiagram
  organizations ||--o{ patients : has
  organizations ||--o{ flag_state : "flags"
  organizations ||--o{ entitlements : "add-ons"
  organizations ||--o{ config : "versioned settings"
  patients ||--o{ exams : "odontogram versions"
  patients ||--o{ perio_charts : "perio versions"
  patients ||--o{ plans : "treatment plans (items in JSON)"
  patients ||--o{ appointments : visits
  patients ||--o{ notes : "clinical notes"
  patients ||--o{ consents : "signed forms"
  consent_templates ||--o{ consents : "version pinned by digest"
  patients ||--o{ prescriptions : "records"
  patients ||--o{ attachments : "photos, x-ray images, DICOM, STL"
  patients ||--o{ invoices : bills
  invoices ||--o{ claims : "manual tracking"
  payers ||--o{ coverage : insures
  patients ||--o{ coverage : holds
  patients ||--o{ recalls : due
  recalls ||--o{ reminders : queued
  appointments ||--o{ reminders : queued
  chairs ||--o{ chair_bookings : "exclusion constraint on time"
  appointments ||--|| chair_bookings : holds
  plans ||--o{ work_orders : "crowns, bridges, dentures"
  patients ||--o{ imaging_requests : requests
  patients ||--o{ imaging_studies : links
  patients ||--o{ specialty_records : "endo, implant, ortho, pediatric, surgery"
  patients ||--o{ patient_links : "patient app link"
  sterilizer_cycles ||--o{ instrument_packs : produces
  organizations ||--o{ outbox : "events, ids only"
  organizations ||--o{ audit_log : "hash chain"
  organizations ||--o{ commands : "idempotency"
  organizations ||--o{ org_counters : "invoice numbers"
```

## 5. Deployment (target topology, NOT BUILT as infrastructure)

No infrastructure code was written and nothing was applied. This is the shape the deploy session and the founder need to decide on; the founder has said test runs on AWS and production targets Huawei Egypt.

```mermaid
flowchart LR
  subgraph Edge
    U["Staff browsers and phones"]
    PT["Kiorex patient app"]
  end
  subgraph Env["Environment (test first, then production)"]
    LB["Load balancer, TLS"]
    API["dental-api container x2<br/>(Node 24, KD_MODE per environment)"]
    WK["Reminder and outbox workers<br/>(scheduler calls /v1/reminders/run;<br/>dispatchOutbox when a consumer exists)"]
    PG[("PostgreSQL 16<br/>daily dump, WAL archive")]
    OBJ["Object store for attachments<br/>NOT BUILT (files are in the database today)"]
    PROM["Prometheus scrape of /metrics<br/>+ alert rules (ops/alerts.yml)"]
  end
  KX["Kiorex platform"]
  PASS["Kiorex Passport OIDC<br/>NOT INTEGRATED (needs the Passport client)"]
  U --> LB --> API
  PT --> KX --> LB
  API --> PG
  API -. later .-> OBJ
  WK --> PG
  PROM --> API
  PASS -. production sign-in .-> API
```

## 6. Swimlane: a patient visit

```mermaid
flowchart TB
  subgraph Patient
    P1["Books or is recalled"] --> P2["Arrives, signs consent if needed"] --> P6["Pays, receives printed receipt"]
  end
  subgraph FrontDesk["Front desk"]
    F1["Registers patient, medical alerts"] --> F2["Books chair and dentist, reminders queued"] --> F3["Checks in"] --> F5["Invoice from priced items, takes payment, tracks claim"]
  end
  subgraph Assistant["Dental assistant"]
    A1["Prepares chair"] --> A2["Uses a released instrument pack (blocked if recalled, expired or held)"]
  end
  subgraph Dentist
    D1["Reviews alerts and last chart"] --> D2["Charts teeth on the odontogram, perio if needed"] --> D3["Signs examination"] --> D4["Plans in phases, presents, records acceptance with consent"] --> D5["Completes the session, note, prescription record, lab order"]
  end
  subgraph Lab["Dental lab"]
    L1["Receives order after impression disinfection"] --> L2["Fabricates, ships"] --> L3["Try-in, fit or remake"]
  end
  P1 --> F1
  F2 --> P2
  F3 --> A1 --> A2 --> D1
  D5 --> F5 --> P6
  D5 -. crown or denture .-> L1
  L3 -. received .-> D5
  D5 -. completed visit opens a check-up recall .-> F2
```
