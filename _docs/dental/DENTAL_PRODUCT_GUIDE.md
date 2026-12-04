# Kiorly Dental: product guide, diagrams and golden-path metrics

Dental runs inside the Radiology repository (ADR-095). Status: `DENTAL_STATUS.md`.

> Consolidated 1 Dec 2026 from 3 documents (see `_docs/DOC_MAP.md`). Status labels in each part are unchanged; the earlier files stay in git history.

## Contents of this document

1. Kiorly Dental: product guide (1 Dec 2026)
2. Kiorly Dental: diagrams (1 Dec 2026)
3. Kiorly Dental: golden-path metrics (30 Nov 2026)

---

## Kiorly Dental: product guide (1 Dec 2026)

_Former file: `_docs/dental/DENTAL_PRODUCT_GUIDE.md`_

Status: **GA** (4 Dec 2026): available to every entitled practice; each practice opens for patient and clinical work once a Kiorly admin records the GDN1 clinical safety review for it, and shows "pending clinical safety review" until then. Earlier status note: The software is complete for the work listed below and tested locally; it is not deployed, and the clinical safety review (gate GDN1), counsel review of consent wording, real adapters and production sign-in are human or vendor actions listed in `DENTAL_STATUS.md`. Diagrams: `DENTAL_PRODUCT_GUIDE.md`. Operations: `kiorly-radiology/apps/dental-api/Docs/RUNBOOKS.md`.

### What it is

A dental practice system for an independent clinic or a department of a Kiorly Clinic: patients and medical alerts, the odontogram (FDI, Universal and Palmer; permanent, primary and mixed dentition; surfaces M D B L P O I), six-site periodontal charting, treatment planning in phases with estimates from the clinic's own fee schedule, appointments and chair scheduling with turnover, clinical notes, consent forms with signatures, prescription records, photos and radiograph files, invoices and payments, manual insurance claims, recalls and reminders, dental lab work orders, sterilization and instrument-pack traceability, reports and CSV for the accountant. Arabic and English with right-to-left, light and dark, desktop and phone.

Where it lives: engine `kiorly-radiology/packages/dental-domain` (pure TypeScript, three-layer model, ADR-095), API `kiorly-radiology/apps/dental-api`, web workspace `kiorly-radiology/apps/dental-web`, staff app module in `kiorly` (Dental product), patient views in `kiorex-platform` (`apps/api/src/dental-care`, `apps/mobile`). Kiorly Clinic stays the system of record for appointments when Dental runs as a department; Dental never imports another product's source.

### Screens

| Area | Web workspace | Staff app (phone) | Patient app |
|---|---|---|---|
| Today dashboard, alerts for recalled or held sterilizer cycles | yes | tiles | |
| Patients: search, register, profile, allergies, anticoagulant, pregnancy | yes | search | |
| Odontogram (interactive SVG, keyboard, three numbering systems) | yes | tap a tooth, add or remove findings, sign | |
| Gum chart (six sites, summary against clinic thresholds) | full grid | summary and depth entry | |
| Treatment plans (phases, dependencies, estimate, present, accept with consent, sessions) | yes | complete a session, consent, accept | plan, progress, estimate |
| Appointments, chairs, free slots, reschedule, no-show | yes | day by chair, next step | next visit, ask for a visit |
| Recalls and reminders | yes | list, remind | due recalls |
| Notes (SOAP, progress, addendum, sealed) | yes | write and sign | |
| Consents (approved forms only, typed or drawn signature, withdraw) | yes | typed signature | |
| Prescription records (print, never claimed as an electronic prescription) | yes | | |
| Files: photos, X-ray images, DICOM, STL (type checked from the bytes) | yes | | |
| Billing: invoices, payments, refunds, void, CSV; claims (manual) | yes | | |
| Lab work orders (disinfection gate before sending) | yes | move along | |
| Sterilization: cycles, indicators, packs, recall | yes | yes (no override) | |
| Settings: readiness checklist, general, chairs, equipment, fee schedule, consent forms, sterilization policy, integrations health, audit | yes | | |
| Platform onboarding (super-admin) | yes | | |

### Roles and permissions

Permissions are in the manifest and enforced by the API on every call (a missing permission answers 403). Development sign-in presets: dentist, hygienist, assistant, administrator, front desk, billing, legal reviewer.

| Permission | Who | What |
|---|---|---|
| dental.view | everyone | read in own organisation |
| dental.chart | dentist, hygienist | odontogram, gum chart, notes, files |
| dental.sign | credentialed dentist | sign examinations, gum charts, notes (needs a VERIFIED credential in the token) |
| dental.plan / dental.treat | dentist | plans, acceptance, sessions, specialty records |
| dental.prescribe | credentialed dentist | prescription records |
| dental.front_desk | reception | register, book, recalls, reminders, consents |
| dental.assist | assistant | chair, packs |
| dental.sterilization.manage | infection control | cycles, indicators, packs |
| dental.lab.manage | assistant, dentist | lab work orders |
| dental.billing.view / manage | billing | invoices, payments, claims |
| dental.consent.manage | legal reviewer | approve consent forms (records the review reference) |
| dental.admin | clinic administrator | chairs, equipment, fees, settings, reports, audit |
| dental.patient_service | Kiorex platform service | patient-app plane only |
| platform admin | Kiorly staff | provision organisations, entitlements, flags with gate references |

Tenant isolation: every table has a row level security policy keyed by the organisation; tests assert that another tenant sees no rows, cannot insert as another tenant, and cannot delete. Audit: every write is recorded in a hash chain; reads of patient data, notes, consents, prescriptions, files and exports are recorded too (ids only, no PHI).

### Flags: what each one needs

Safety controls are never flags: sterilization release, disinfection before a physical impression leaves, consent, guardian consent, pregnancy screening for imaging, credentialed sign-off.

| Flag | Default | What it is waiting for | Owner |
|---|---|---|---|
| `dental.enabled` | OFF, launch-locked | GDN1: clinical safety review by a credentialed dentist; the gate reference comes from the control plane or the founder, never from code | Founder, dental lead |
| `dental.lab_work_orders` | ON with the add-on | nothing: an ordinary capability | |
| `dental.staff_app` | ON with the add-on | nothing: an ordinary capability | |
| `dental.imaging` | OFF, launch-locked | a real Radiology engine adapter (today simulated), validated imaging devices, GDN1 | Radiology team, dental lead |
| `dental.marketplace` | OFF, launch-locked | GDN2: counsel and dental board; Kiorex listing verification | Counsel, founder |
| `dental.messaging` | OFF, launch-locked | a messaging provider (account, approved templates, sender registration) and a real notifier adapter (not built) | Founder, KX-24 owner |
| `dental.erx_handoff` | OFF, launch-locked | the Clinic eRx endpoint that accepts a prescription start, a real `PrescriptionPort` adapter (not built), counsel on the prescriber's legal framework | Clinic eRx team, counsel |
| `dental.patient_app` | OFF, launch-locked | counsel sign-off on sharing records with the patient app; a per-clinic service credential from Kiorex Passport; the real HTTP adapter is tested against a stub only | Counsel, Passport owner |
| `dental.ai` | OFF, cannot be switched on | diagnostic dental AI is not built | |

### Things the clinic must configure before the first patient

The Readiness tab in Settings shows each step with its owner: dental add-on (Kiorly), the master flag with its gate (Kiorly with the founder's reference), at least one chair, a fee schedule (an unpriced procedure cannot be invoiced), consent forms approved by the clinic's counsel (starter forms are drafts and cannot be signed), the infection-control policy approved by the officer (without it no sterilizer cycle is released), an autoclave, and the guardian-consent age (default 21, the cautious choice, counsel decides).

### Language, accessibility, states

English and Arabic with right-to-left layout, Arabic names for all 52 teeth, surfaces, conditions and procedures; Western digits by default (as in the staff app), Arabic-Indic digits optional in Settings; light and dark themes; the browser suite runs axe-core (WCAG 2.1 A and AA plus best practice) on 22 screens in English and Arabic, light and dark, desktop and a 375 px phone with zero violations and the strict content security policy intact. Every list has loading, empty and error states; every write shows the server's reason; staff-app clinical writes are refused while offline and never queued.

### Tests

See `DENTAL_STATUS.md` for the numbers of the last run.

---

## Kiorly Dental: diagrams (1 Dec 2026)

_Former file: `_docs/dental/DENTAL_DIAGRAMS.md`_

Mermaid, rendered by GitHub and most Markdown viewers. Sources: `kiorly-radiology/packages/dental-domain`, `kiorly-radiology/apps/dental-api` (migrations `001_init.sql`, `002_practice.sql`), `apps/dental-web`, the staff app (`kiorly`, repo `kiorly`) and the patient app (`kiorex-platform/apps/mobile` and `apps/api/src/dental-care`). Where a picture and the code disagree, the code wins.

Status labels: **BUILT** (code and tests in the repo, not deployed), **FIXTURE_TESTED** (against a local stub or mock), **SIMULATED**, **OFF** (built, behind a flag that stays off until its dependency exists), **UNVERIFIED** (needs a human, vendor, regulator or counsel), **NOT BUILT**. Nothing here is deployed and nothing claims a regulatory, vendor or legal approval.

### 1. Architecture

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

### 2. Sequence: plan to treatment to billing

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

### 3. State machines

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

### 4. Data model (ER)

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

### 5. Deployment (target topology, NOT BUILT as infrastructure)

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

### 6. Swimlane: a patient visit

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

---

## Kiorly Dental: golden-path metrics (30 Nov 2026)

_Former file: `_docs/dental/DENTAL_GOLDEN_PATH_METRICS.md`_

This is an honest record of running the Kiorly Vertical Framework (KVF) golden path (`RAD_PRODUCT_ARCHITECTURE.md`) for the fifth vertical. Every number was measured in this run. Nothing is estimated, and no effort-reduction percentage is claimed.

### Steps as run

| Step | Command or action | Result |
|---|---|---|
| Scaffold | `npm run scaffold -- dental "Kiorly Dental" "كيورلي لطب الأسنان" <25 capabilities>` | 0.12 s, 4 files, 57 lines |
| Scaffold conformance | `node --test test/*.test.ts` | **FAILED** with `AI_FLAG@featureFlags`. KVF 1.1 does not emit the `<id>.ai` flag when `ai-integration` is requested, although the guide says "passes validation on generation". Fixed in KVF 1.2.0, with a regression test. |
| Workspace install | `npm install` | **FAILED** with a 404 on `@kiorly/vertical-framework@0.1.0`. KVF had moved to 1.1.0, but radiology-domain, the radiology API and the scaffold template still pinned 0.1.0, so a fresh install was already broken at `18cccc3`. Fixed with `"*"` workspace ranges and in the scaffold template. |
| Manifest | `packages/dental-domain/src/manifest.ts` | 98 lines; `validateManifest` returns no issues; `runConformance` passes all four modes (two structures × Kiorex connected or disconnected, plus outage, every flag off, missing entitlement and each marketplace switch) |
| Domain code | 16 modules in `packages/dental-domain/src` | 1,182 lines of source, 412 lines of tests, 31 tests |
| Registry | `test/registry.test.ts` at the repo root | Radiology and dental register together with no event collision |
| Fitness functions | `test/architecture.test.ts` | Applied to dental automatically (layer imports, no I/O, no cycles, manifest plus conformance present, no tax-authority code, no clinical-AI enabling). The PHI-free event check was extended to dental. |
| Whole repo | `npm run typecheck && npm test` | 148 tests pass after the dental core commit `7010894`; 181 after the API slice `d2143f1` (dental API: 1,707 lines including migration and tests, 33 e2e tests) |

### Reuse

| Measure | Value |
|---|---|
| Capabilities consumed | 29. Of these, 25 are existing catalogue entries and 4 are new in KVF 1.2 (`specialty-charting`, `multi-session-plans`, `external-work-orders`, `diagnostic-imaging`). |
| Shared-engine ports | 11. Nine are EXISTS_REUSE (appointments, patient, imaging, eRx, pathology lab order, referral, Pay, notifications, audit), one is EXISTS_EXTEND (inventory) and one is NOT_BUILT (insurance, Phase 1). |
| KVF symbols used by dental | 16 distinct functions or types from 10 of the 16 dental modules: state machine, charting snapshot, plan and work-order primitives |
| Re-implemented shared engines | 0. Dental owns no appointments, patients, invoices, payments, PACS, viewer, eRx or lab order. |

### Existing modules changed

| Module | Change | Lines |
|---|---|---|
| KVF (`packages/vertical-framework`) | Additive 1.2.0: 5 new files (`state-machine`, `errors`, `charting`, `plans`, `work-orders`), 4 catalogue entries, scaffold AI-flag fix, dependency range, version | 252 new source lines plus about 20 changed; 1 new test file with 4 tests |
| Radiology domain and Radiology API | `package.json` dependency range only (`0.1.0` to `*`) | 0 source lines |
| Repo root | `package.json` scripts, `architecture.test.ts` (dental PHI check), new `registry.test.ts` | about 25 |
| Clinic (`clinics-management`) | New pure bridge module and its test, six flag keys in the registry, docs. No `schema.prisma`, `openapi.json` or `app.module.ts` change. | 7 files, +323 / -3 |
| kiorex-contracts | Six catalogue entries, a product type, regenerated constants, tests, changelog | Minor 1.20.0, additive |
| kiorex-platform | Dental category as a filter over existing listings, flag, web tile, tests | 1 commit |
| kiorex-account (Kiorly site) | Product card EN and AR | 1 commit |
| kiorly (staff app) | Module, 3 screens, i18n, registry hook, tests | 12 files, +562 / -7 |

### What KVF did not cover (each vertical still builds)

This is the domain itself: tooth numbering, surface validity, dentition rules, perio arithmetic, procedure catalogue, specialty records, sterilization logic, listing de-duplication, localization strings and the API slice with its tables, RLS and tests. That matches the guide's "per new vertical you still build" list.

### Lessons fed back

1. Scaffold output must be validated in KVF's own tests for every capability combination, not only the reference one. A regression test now covers `ai-integration`.
2. Internal workspace packages should never pin a version. `*` is now used everywhere, including the scaffold.
3. The state machine was copied once (Radiology) before a second vertical needed it. It now lives in KVF; Radiology's adoption is a separate refactor (follow-up).
