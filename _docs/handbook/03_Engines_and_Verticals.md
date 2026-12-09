# Engines and verticals

*Handbook 03 of 12. Status as of 1 Dec 2026. Deep documents: `../lab/`, `../radiology/`, `../dental/`, `../erx/`, `../identity/`.*

## Status at a glance

| Engine | What it does | Status | Switched on? | Needs before real use |
|---|---|---|---|---|
| **Laboratory** (ADR-065, extends `kiorly-lab`) | Orders, specimens, QC, instrument gateway, critical-result escalation, report verification v2, FHIR R4 export, diagnostic wallet, electronic orders, B2B referrals | BUILT; analyzers **SIMULATED** or **FIXTURE_TESTED** | Flags launch-locked | Real analyzers and vendor validation, LOINC licence, pathologist and regulator review, legal-signature provider, the pilot clinic's prescriber gate OFF to WARN to ENFORCE (founder only) |
| **Radiology** (ADR-071, ADR-075, ADR-098) | RIS, reporting, peer review, sealed reports, web console, staff app, patient results proxy, PACS DICOMweb, Google Drive export | BUILT; PACS **FIXTURE_TESTED** on a local Orthanc, Drive on a mock; patient proxy MOCK port | Flags OFF | Vendor PACS, real modality and Edge listener, Google OAuth client, KMS-backed secret store, radiologist sign-off policy |
| **Dental** (ADR-095, in `kiorly-radiology`) | Odontogram (32 teeth), gum chart, treatment plans, sterilization, lab work orders, billing | BUILT, **BETA**; `dental.*` flags OFF | Off | Clinical review before enabling; patient screens only jest-tested |
| **eRx** (ADR-066, `kiorex-erx-core`) | Immutable signed snapshot, trust levels, cancel and supersede, relay to the chosen pharmacy | BUILT, all flags **OFF**, no key | Off | Managed KMS key (paid), SDK wiring, counsel on legal meaning. **Never called integrated or legally valid.** Controlled medicines always blocked |
| **Patient identity** (ADR-097, `kiorex-patient-identity`) | Matching, merge and review, onboarding, document text | BUILT and merged; adopted by Clinic; not deployed | Not deployed | Pharmacy, Lab and Radiology adoption, PDPL counsel, OCR and speech hosting, insurance eligibility |
| **Pay** (`kiorex-pay-contract`) | PSP adapters, routing, reconciliation, commission collection | BUILT on **mock** providers; 123 pay tests green | Mock only | Licensed partner agreements, counsel on funds flow, real providers (FD-04) |
| **Shared engines** (ADR-099, `kiorex-engines`) | Policy, config resolver, event inbox, PO approval tiers, three-way match, bank reconciliation | BUILT; first adoptions in Pharmacy and Lab | PO tiers off by default | Adoption by the remaining reference engines |

## Laboratory: order to result

Simplified from the Lab engine documents; `ENTERED_IN_ERROR` follows ADR-082.

```mermaid
stateDiagram-v2
  [*] --> Ordered: clinic or Kiorex order
  Ordered --> Collected: sample taken
  Collected --> Received: lab accessioning
  Received --> Analysed: analyzer or manual entry
  Analysed --> Verified: QC pass, signatory verifies
  Verified --> Released: report to doctor and patient
  Analysed --> CriticalAlert: critical value
  CriticalAlert --> Verified: acknowledged
  Verified --> EnteredInError: wrong patient, specimen or test
  Released --> EnteredInError
  Released --> [*]
```

## Radiology: referral swimlane

```mermaid
flowchart LR
  subgraph Doctor["Clinic doctor"]
    D1["Referral with consent"]
  end
  subgraph Platform["Kiorex platform"]
    P1["Relay: RadiologyReferral event<br/>contracts 1.19.0"]
  end
  subgraph Radiology["Radiology staff"]
    R1["Accept and book exam"]
    R2["Perform study, images to PACS"]
  end
  subgraph Rad["Radiologist"]
    X1["Draft report"]
    X2["Peer review if required"]
    X3["Sign and release"]
  end
  subgraph Patient["Patient"]
    PT1["Results in the app<br/>read-through, nothing stored on Kiorex"]
  end
  D1 --> P1 --> R1 --> R2 --> X1 --> X2 --> X3 --> PT1
  X3 -.report released.-> D1
```

Report version machine: ASSIGNED, DRAFT, IN_REVIEW, SIGNED, RELEASED, SUPERSEDED or ENTERED_IN_ERROR (see `../radiology/RAD_PRODUCT_ARCHITECTURE.md`). Dental has its own state machines in `../dental/DENTAL_PRODUCT_GUIDE.md`.

## Where the engines are tested

Counts are from Phase 0 test evidence (local, synthetic data, 30 Nov 2026) and the Radiology run; they are not a statement about deployed behaviour.

```mermaid
xychart-beta
  title "Tests passing per package (local, 30 Nov 2026)"
  x-axis ["contracts", "identity", "radiology ws", "pay unit", "erx-core", "platform gov", "pay-contract"]
  y-axis "tests" 0 --> 550
  bar [511, 231, 246, 83, 51, 42, 40]
```

## What an engineer needs to know

- Add a new vertical with the Kiorly Vertical Framework: manifest, registry, fitness rules; guide in `../radiology/RAD_PRODUCT_ARCHITECTURE.md` (Part "Adding a vertical").
- Change a shared engine: edit `platform/engines`, bump `kiorex-engines/package.json`, `node kiorex-engines/build.mjs && npm pack`, copy the tarball into each consumer's `vendor/`.
- Roles and permissions are enforced by the API on every call; development sign-in presets exist only in development.

## Shared engines outside the 50-engine audit

| Engine | Repository and package | Owns | Consumers | State |
|---|---|---|---|---|
| E51 Health Twin 3D | `mshall/kiorex-health-twin` (private), `@kiorex/health-twin` 0.1.0 | anatomy ids and manifest, 3D rendering, picking, layers, snapshot view models, reference dashboard | Clinic web and Kiorex patient web (local branches, flag off, not pushed); other verticals not integrated | FIXTURE_TESTED; not deployed; not clinically reviewed; not production ready (ADR in `_docs/adr/`) |

Depends on: nothing in the workspace at run time. Products supply authorized reads, consent decisions and routes.
Never vendor it into a public repository.

<!-- TRACE:BEGIN (generated by platform/traceability/render-handbook.mjs; edit the generator, not this block) -->
## Engine usage and flow map (as built, from code, 1 Dec 2026)

*Generated by `node platform/traceability/render-handbook.mjs` from the registries in `platform/traceability/` (this supersedes the Phase 0 "engine usage and flow map" card). Static analysis of source at the commits below; **no product test, deployment or runtime was exercised by this audit**, so every cell is an evidence label, not a pass.*

Audited commits (remote tips, read with `git archive`, working trees untouched):

| Repo | Commit | Local checkout was |
|---|---|---|
| kiorly-clinic | `f3436bcc` | `4628c001` |
| kiorex-platform | `d23fb128` | `6ac88516` |
| kiorly-pharmacy | `630688db` | `f1568127` |
| kiorly-lab | `a997e533` | `c565c90b` |
| kiorly-radiology | `8377d01d` | `4570fcbf` |
| kiorly-dental | `b6e36658` | `1b2a6061` |
| kiorex-account | `007627f2` | `529738fa` |
| kiorex-erx-core | `5a36f7db` | `5a36f7db` |
| kiorex-patient-identity | `104865c8` | `957a246a` |
| kiorex-pay-contract | `2fe92444` | `578d8fba` |
| kiorly-staff-app | `8b455b9f` | `a8e0b649` |
| kiorex-contracts | `5428e920` | `c90fa2c8` |
| workspace-root | `d6b5ef2c` | `d6b5ef2c` |

### What is in the registries

| File (`platform/traceability/`) | Holds |
|---|---|
| `engine-registry.json` | E01 to E50: owner, code paths, ports, state owner, persistence boundary, events owned, shared modules |
| `engine-product-map.json` | 50 engines x 8 products: adoption, adapter path, pinned version, deployment, test-file counts |
| `engine-dependency-graph.json` | reference edges, observed shared-module edges, package and module cycles |
| `user-flow-registry.json` | six flows: stages, resolved endpoints, events, failure paths, as-built and intended diagrams, state machines |
| `event-producer-registry.json` | every contracts event with emission evidence, plus unregistered and local-only events |
| `event-consumer-registry.json` | every event with Kiorex route and product handlers, HANDLED or ACK_ONLY |
| `event-contract-matrix.json` | schema facts, privacy-review field flags, alias, actual vs expected consumers |
| `e2e-coverage-matrix.json` | scenario files per flow and mode, failure-path candidate pointers, no results claimed |
| `engine-readiness-matrix.json` | independent dimensions per engine using the evidence labels |
| `event-discrepancies.json, gap-list.json, fitness-baseline.json` | findings, prioritised gaps, the fitness ratchet |

Status labels used everywhere: PLANNED, BUILT, FIXTURE_TESTED, SIMULATED, LOCAL_E2E_TESTED, DEPLOYED, SIGNED_IN_VERIFIED, ENABLED, UNVERIFIED, BLOCKED, NOT_APPLICABLE. A dimension that nobody proved stays UNVERIFIED.

### Product x engine adoption

`B` = code found for a product the engine is meant for (2 or more source files match the engine's path signature), `b` = code found where the engine is not required, `?` = required but not found (or only one weak match), `-` not applicable, `.` nothing found and not required. **Path signatures are a heuristic** (gap G-P2-02): they find where code lives, not that it works or is enabled. N is the Nurse slice of Clinic.

| Engine | Name | C | N | P | L | R | D | KX | PP | Shared package modules |
|---|---|---|---|---|---|---|---|---|---|---|
| E01 | Identity/Authentication | B | B | B | B | B | B | B | B | none |
| E02 | Authorization | B | B | B | B | B | B | B | B | policy |
| E03 | Multi-Tenancy | B | B | B | B | B | B | B | B | none |
| E04 | Organization Management | B | B | B | B | B | B | B | B | none |
| E05 | Module and Vertical Registry | B | b | B | B | B | B | B | - | none |
| E06 | Entitlement and Feature Flag | B | B | B | B | B | B | B | - | flag-gate |
| E07 | Configuration | B | B | B | B | B | B | B | B | config-resolver, config-store |
| E08 | Localization | B | B | B | B | B | B | B | B | none |
| E09 | Provider Onboarding | B | B | B | B | B | B | B | - | provider-kyc |
| E10 | Patient Identity | B | B | B | B | B | B | B | - | provider-nid |
| E11 | Patient Management | B | B | B | B | B | B | B | - | none |
| E12 | Clinical Records | B | B | b | - | B | B | B | - | none |
| E13 | Scheduling | B | B | - | B | B | B | B | - | none |
| E14 | Queue Management | B | B | B | B | B | B | b | - | none |
| E15 | Clinical Order Engine | B | B | B | B | B | B | B | - | none |
| E16 | Prescription Engine | B | b | B | - | - | B | B | - | provider-esign |
| E17 | Diagnostic Results | B | b | b | B | B | B | B | - | none |
| E18 | Referral | B | B | b | B | B | B | B | - | none |
| E19 | Consent and Data Sharing | B | B | B | B | B | B | B | - | consent |
| E20 | Clinical Terminology | B | B | B | B | B | B | B | - | terminology |
| E21 | Care Pathway | B | B | b | - | b | B | B | - | pathway |
| E22 | Clinical Safety | B | B | B | B | B | B | B | - | safety-rules |
| E23 | Catalog | B | B | B | B | B | B | B | - | none |
| E24 | Pricing | B | B | B | B | B | B | B | B | none |
| E25 | Commerce Order | B | B | B | B | - | - | B | b | none |
| E26 | Inventory | B | b | B | B | B | B | - | - | none |
| E27 | Procurement | - | - | B | B | B | B | - | - | procurement, maker-checker |
| E28 | Fulfillment | b | B | B | B | - | - | B | - | provider-maps |
| E29 | Billing and Invoicing | B | B | B | B | B | B | B | - | none |
| E30 | Kiorly Pay | B | B | B | B | B | B | B | - | none |
| E31 | Financial Ledger | B | B | B | B | B | B | B | - | none |
| E32 | Reconciliation and Settlement | B | B | B | B | B | B | B | - | reconcile, provider-bank |
| E33 | Subscription | B | B | B | B | B | B | B | - | none |
| E34 | Insurance and Claims | B | B | B | B | B | B | B | - | claims, provider-insurance |
| E35 | Commission and Revenue Sharing | B | B | B | B | - | - | B | - | none |
| E36 | Marketplace | B | b | B | B | B | B | B | b | none |
| E37 | Search | b | b | - | - | - | - | B | b | none |
| E38 | Notification | B | B | B | B | B | B | B | B | comms-client, provider-push, provider-apns, provider-push-sender, provider-otp |
| E39 | Communication | B | B | B | B | b | b | B | b | none |
| E40 | CRM and Engagement | B | b | B | B | b | b | B | - | engagement |
| E41 | Ratings and Reputation | B | b | b | - | b | b | B | - | none |
| E42 | AI Orchestration | B | b | - | B | - | - | B | - | ai-orchestration |
| E43 | Knowledge and RAG | - | - | - | - | - | - | - | - | rag |
| E44 | Workflow and Business Rules | B | B | B | B | B | B | B | - | maker-checker |
| E45 | Integration and Interoperability | B | B | B | B | B | B | B | B | provider-runtime, provider-harness, provider-pacs, provider-lab, provider-transport, provider-webhook, providers |
| E46 | Event and Messaging | B | B | B | B | B | B | B | B | event-inbox, inbox-runner |
| E47 | Document and Media | B | B | B | B | B | B | B | - | provider-malware |
| E48 | Audit and Compliance | B | B | B | B | B | B | B | B | audit-chain, provider-audit |
| E49 | Reporting and Analytics | B | B | B | B | B | B | B | - | none |
| E50 | Observability | B | B | B | B | B | B | B | B | slo, request-stats |

Pinned shared packages (`@kiorex/engines` source is 0.14.0): kiorly-clinic 0.13.4, kiorex-platform 0.13.4, kiorly-pharmacy 0.14.0, kiorly-lab 0.14.0, kiorly-radiology 0.14.0, kiorly-dental 0.14.0, kiorex-account 0.10.1. Contracts pins: kiorly-clinic 1.71.0, kiorex-platform 1.70.1, kiorly-pharmacy 1.68.0, kiorly-lab 1.49.0, kiorly-radiology 1.70.0, kiorly-dental 1.70.0 (index on disk is 1.73.0). 336 of 400 engine-product cells are BUILT.

### Dependencies and cycles

Reference design: 219 declared engine edges; observed from shared-module imports: 17. **Package cycles: 0 runtime, 0 including dev. Module import cycles inside `@kiorex/engines`: 0. Radiology-family package cycles: 0.** 44 workspace packages were read. Business-level cycles in the reference design (4 component(s)) are expected because workflows run both ways; they are not package cycles. Three observed shared-module edges are not in the reference design (E09 to E45, E10 to E45, E28 to E45, all through the shared webhook and transport helpers); the `providers.ts` aggregator edges are listed as aggregator imports.

### Events: registered vs real

Contracts `1.73.0` index on disk: **186 events** (19 emitted, 4 kiorly-extra, 163 v2-draft); producers by registry metadata: kiorly-clinic 75, kiorex 59, kiorly-pharmacy 5, kiorly-lab 9, kiorex-account 5, kiorex-control-plane 1, kiorly-radiology 15, kiorly-dental 16, kiorly-products 1. Still 138, not a different number. Alias in use: `APPOINTMENT_RESCHEDULED` for `RESCHEDULED` (Kiorex accepts both). No duplicate names, no case-insensitive collisions, no orphan or missing schema files, every event has an example.

Emission evidence in source: 14 EMITTED_VIA_CONSTANT_OR_MAPPER, 163 EMITTED_DIRECT_SITE, 1 OTHER_REPO_ONLY_UNVERIFIED_ROLE, 8 NO_EMISSION_SITE_FOUND. Consumers: the Kiorex route handles 53 case groups and acknowledges 3 without behaviour (default for anything else is IGNORED).

| Discrepancy | Count | Examples and meaning |
|---|---|---|
| Registered, no emission site found | 9 | `LabStructuredResultsShared`, `session.revoked`, `MedicationOrderShared`, `ProviderVerificationDecided`, `CommunicationRequested`, `VerticalVisitOutcome`, and 3 more. Includes `PatientConsentRevoked` (consent revocation is not published, G-P0-02). |
| Required consumer without handler | 0 | : Clinic-originated waitlist offers fall to the default IGNORED (G-P0-03). |
| Registered, no consumer at all | 101 | 59 are v2-draft (no consumer required yet); includes `LabReportCorrected`, which the Clinic handler does not switch on (G-P0-01). |
| Emitted but unregistered | 29 | Clinic internal notification topics (9), Kiorex outbox jobs that are signed REST commands (`kiorly.*`, `nurse_lab.*`) or internal (`pay.*`), and `LabFacilityRecordUpdated` (signed REST, not an event). All classified. |
| Domain events local only, unregistered | 0 | Radiology 13 and Dental 11 domain events live in the product outbox by design (no Kiorex consumer). |
| Producer metadata incomplete | 6 | `LabResultReleased`, `LabReportRevoked`, `LabStructuredResultsShared`, `LabOrderStatusChanged`: another Kiorly product emits it and the index `producers` list does not name it. |
| Duplicate, orphan or missing schema | 0 | none |

Generic status words (`COMPLETED`, `CHECKED_IN`, `NO_SHOW`, `RESCHEDULED`) make a text search ambiguous, so their producer and consumer evidence was restricted to the Clinic outbox mapper and the Kiorex `BOOKING_EVENTS` route and read by hand.

### Six flows, as built vs intended

Each flow lists the intended model first (from the architecture brief) and then what the code does. Failure scenarios show how many have a **candidate** test found by keyword in test titles; relevance of those candidates was **not reviewed** and none was run, so they are pointers, not coverage.

#### F1: registration - Registration: front desk, QR, Passport, import, OCR

Modes: standalone (Clinic only); marketplace-linked (Passport / Health Passport redeem). Engines: E01, E02, E03, E04, E06, E07, E08, E10, E11, E12, E19, E38, E42, E44, E45, E46, E47, E48, E49, E50.

Intended:

```mermaid
flowchart TD
 A[Patient or reception] --> B[Manual / QR / OCR / Passport / import]
 B --> C[E10 normalize and match on strong identifiers]
 C --> D{Outcome}
 D -->|Verified existing| E[Link authorized existing record]
 D -->|No match| F[Create new record]
 D -->|Possible match or conflict| G[Human review]
 G --> H[Approve link or create or reject]
 E --> I[E11 local patient registry]
 F --> I
 H --> I
 I --> J[E19 consent and record access]
 J --> K[Registration completed]
 K --> O[E46 outbox]
 O --> M[E38 notify and E48 audit]
```

As built:

```mermaid
sequenceDiagram
 participant P as Patient or reception
 participant C as Clinic API
 participant ID as patient-identity package
 participant OB as Clinic outbox
 participant KX as Kiorex webhook route
 P->>C: POST /public/registration/:token (QR or link)
 C->>ID: normalize and match (blind-index tokens)
 alt strong identifier match
 C-->>P: submission queued, staff confirms link
 else possible match or conflict
 C->>C: human review queue (submissions/:id/match)
 else no match
 C->>C: reviewer accepts, record created
 end
 C->>OB: PatientRegistration* and PatientIdentity* (identity-events.service)
 OB->>KX: signed webhook (only some are consumed)
 Note over KX: events are acknowledged, not applied: PatientIdentity events have no Kiorex effect yet
```

Differences and findings:

- Registration and identity events are emitted by Clinic only; no other product registers patients through the identity engine into a matching outbox (Pharmacy, Lab, Radiology import @kiorex/patient-identity helpers but emit none of the PatientRegistration* events).
- Contracts register PatientIdentityVerified, PatientRecordLinked and PatientConsentRevoked, but no emission site exists in any scanned source (constants only).
- Kiorex has no consumer behaviour for PatientRegistration*/PatientIdentity* beyond the default acknowledge route (webhooks.service default: IGNORED).
- OCR and speech drafts run through a document-text provider port; real OCR/speech hosting is not deployed (handbook 03: needs hosting and PDPL counsel).

| Stage | Engines | Entry points (verified routes) | Events |
|---|---|---|---|
| S1 Public QR / link registration submit | E10 E47 E03 | `GET /public/registration/:token`; `POST /public/registration/:token` | `PatientRegistrationStarted` |
| S2 Normalize and match (human review on possible match) | E10 E44 | `POST /patients/identity/match`; `POST /registration/submissions/:id/match` | `PatientIdentityMatched` `PatientIdentityConflictDetected` |
| S3 Accept / reject submission (reviewer) | E11 E19 E02 | `POST /registration/submissions/:id/accept`; `POST /registration/submissions/:id/reject` | `PatientRegistrationCompleted` `PatientRegistrationFailed` `PatientIdentityCreated` `PatientRecordLinked` |
| S4 Passport / Health Passport redeem | E01 E10 | `POST /patients/passport/redeem`; `POST /patients/passport/confirm` | `HealthPassportRedeemed` |
| S5 Kiosk and offline drafts | E10 E14 | `POST /public/kiosk/new-patient`; `POST /patients/offline-drafts/sync` | none |
| S6 Document OCR / voice draft (AI gated) | E42 E47 | `POST /patients/onboarding/draft/id-ocr` | none |
| S7 Relationships / guardians | E11 E19 | `POST /patients/:id/relationships` | `PatientRelationshipCreated` |

Failure scenarios: 8; with a candidate test pointer: 8; with none: 0. Safety gates: Matching never auto-merges on name, phone or date of birth alone (engine rule; verify per test); AI/OCR drafts are suggestions for a human, clinical AI default off; No raw identifiers in Passport events (opaque references).

#### F2: appointment-booking - Appointment booking (Kiorex marketplace orchestrating, Clinic owning the appointment)

Modes: marketplace (Kiorex hold, deposit, confirm); standalone (front desk, clinic link; no Kiorex); Kiorex outage (Clinic continues). Engines: E01, E02, E03, E04, E06, E07, E08, E09, E10, E11, E13, E14, E23, E24, E25, E29, E30, E31, E35, E36, E37, E38, E40, E41, E44, E45, E46, E48, E49, E50.

Intended:

```mermaid
sequenceDiagram
 participant P as Patient
 participant K as Kiorex
 participant C as Kiorly Clinic
 participant Pay as Pay engine
 participant N as Notification
 P->>K: Discover verified provider and service
 K->>C: Query live slots
 C-->>K: Availability
 P->>K: Choose time
 K->>C: Idempotent hold
 C-->>K: Hold reference and expiry
 opt Deposit needed and supported
 K->>Pay: Initiate payment
 Pay-->>K: Verified result
 end
 K->>C: Confirm held slot
 C-->>K: APPOINTMENT_CONFIRMED
 K->>N: Confirmation and reminders
 N-->>P: Appointment details
 P->>C: Attend
 C-->>K: CHECKED_IN or COMPLETED
```

As built:

```mermaid
sequenceDiagram
 participant P as Patient
 participant K as Kiorex API
 participant C as Clinic marketplace API
 participant PAY as Kiorex Pay
 participant WH as Kiorex webhook route
 P->>K: GET /providers/:id/slots
 K->>C: GET /marketplace/v1/clinics/:clinicId/slots
 P->>K: POST /bookings (Idempotency-Key)
 K->>C: POST /marketplace/v1/holds (HMAC)
 C-->>K: hold id and expiry
 opt deposit
 K->>PAY: POST /bookings/:id/deposit-checkout
 PAY-->>K: payment captured (verified)
 K->>C: POST /marketplace/v1/bookings/:ref/deposit-paid
 end
 P->>K: POST /bookings/:id/confirm
 K->>C: POST /marketplace/v1/bookings (Idempotency-Key)
 C->>C: appointment SCHEDULED to CONFIRMED (Clinic owns state)
 C-->>WH: outbox APPOINTMENT_CONFIRMED (signed)
 WH->>K: booking.applyEvent: CONFIRMED
 C-->>WH: CHECKED_IN / COMPLETED / NO_SHOW / CANCELLED_*
 Note over K,C: Kiorex outage: Clinic keeps working, outbox retries. Clinic outage: Kiorex answers 503 CLINIC_SYSTEM_BUSY, booking stays HELD or UNCERTAIN and reconciles by GET-by-ref
```

Differences and findings:

- As-built matches the intended model: Clinic owns the appointment, Kiorex orchestrates (booking-state.ts: 'Kiorly appointment status is authoritative').
- Notification to the patient is sent by the Kiorex messaging hub (mock senders; real providers blocked FD-04), not by a separate Notification engine hop.
- WAITLIST_OFFER_CREATED and WAITLIST_OFFER_EXPIRED are acknowledged with no action in Kiorex (route returns IGNORED); WAITLIST_OFFER has no handler under that name (delivery path is the waitlist module).
- Appointment event names are generic status words (CHECKED_IN, COMPLETED, NO_SHOW, RESCHEDULED), so a static search for consumers is ambiguous: consumers were verified by hand in webhooks.service.ts BOOKING_EVENTS.

| Stage | Engines | Entry points (verified routes) | Events |
|---|---|---|---|
| S1 Discover provider and live slots | E36 E37 E23 | `GET /providers/:id/slots`; `GET /marketplace/v1/clinics/:clinicId/slots` | `SLOTS_CHANGED` `PROVIDER_PROFILE_UPDATED` `LISTING_STATUS_CHANGED` |
| S2 Idempotent hold | E13 E36 | `POST /bookings`; `POST /marketplace/v1/holds` | none |
| S3 Deposit (optional, supported tenders only) | E30 E31 E24 | `POST /bookings/:id/deposit-checkout`; `POST /marketplace/v1/bookings/:externalRef/deposit-paid` | none |
| S4 Confirm held slot (Clinic is the only confirmer) | E13 E44 | `POST /bookings/:id/confirm`; `POST /marketplace/v1/bookings` | `APPOINTMENT_CONFIRMED` `MARKETPLACE_BOOKING_CONFIRM_TIMEOUT` |
| S5 Event delivery to Kiorex (state follows Clinic) | E46 E36 | `POST /webhooks/kiorly` | `CHECKED_IN` `CHECK_IN_REVERTED` `COMPLETED` `NO_SHOW` `CANCELLED_BY_CLINIC` `CANCELLED_BY_PATIENT` `RESCHEDULED` |
| S6 Cancel / reschedule by either party | E13 E30 | `POST /bookings/:id/cancel`; `POST /bookings/:id/reschedule`; `POST /marketplace/v1/bookings/:externalRef/cancel`; `POST /marketplace/v1/bookings/:externalRef/reschedule` | none |
| S7 Waitlist autofill | E13 E38 | `POST /marketplace/v1/waitlist`; `POST /marketplace/v1/waitlist/offers/:offerId/accept` | `WAITLIST_OFFER` `WAITLIST_OFFER_CREATED` `WAITLIST_OFFER_EXPIRED` |
| S8 Commission charge and review invitation after completion | E35 E41 E40 | none (event or internal path) | `COMMISSION_CHARGE_CREATED` `COMMISSION_CHARGE_REVERSED` `COMMISSION_CHARGE_STATUS_CHANGED` `REVIEW_INVITATION_ELIGIBLE` |

Failure scenarios: 12; with a candidate test pointer: 12; with none: 0. Safety gates: Kiorex never confirms independently of Clinic (ADR-005); Safety controls are never flags (ADR-025); Provider-led bookings never carry the marketplace fee (growth rule).

#### F3: erx - eRx: issue, relay, verify, dispense (standalone and marketplace)

Modes: standalone (print or direct hand-off); marketplace (patient picks a pharmacy, Kiorex relays); manual lawful process (Pharmacy manual prescription). Engines: E01, E02, E03, E06, E07, E09, E10, E11, E12, E15, E16, E19, E20, E22, E23, E24, E25, E26, E28, E29, E30, E31, E36, E38, E44, E45, E46, E47, E48, E49, E50.

Intended:

```mermaid
sequenceDiagram
 participant Dr as Credentialed Doctor
 participant C as Clinic
 participant X as Kiorex
 participant P as Patient
 participant Rx as Pharmacy
 Dr->>C: Finalize encounter and prescription
 C->>C: Prescriber, consent, safety, immutable version
 opt Approved signing infrastructure
 C->>C: Sign digest through KMS adapter
 end
 C-->>X: PrescriptionIssued
 X-->>P: Prescription in authorized record
 P->>X: Select pharmacy
 X-->>Rx: Authorized relay with opaque token
 Rx->>Rx: Verify identity, expiry, trust, interactions, stock
 alt Verification fails or controlled drug
 Rx-->>X: Reject or block
 else Credentialed pharmacist approves
 Rx->>Rx: Idempotent single dispense
 Rx-->>X: DispenseCompleted
 end
 C-->>X: Cancellation or supersession
 X-->>Rx: Propagate latest version
```

As built:

```mermaid
sequenceDiagram
 participant Dr as Doctor
 participant C as Clinic
 participant X as Kiorex webhook and vault
 participant RL as Kiorex rx-relay
 participant Rx as Pharmacy
 Dr->>C: POST /encounters/:id/prescription/send
 Note over C: erx-core trust policy and validity, signing flag OFF, no key, HMAC attestation only
 C-->>X: PrescriptionIssued (signed webhook)
 X->>X: vault copy under consent (records)
 X->>RL: rxRelay.onClinicEvent
 alt pharmacy bound by explicit patient choice
 RL-->>Rx: POST /webhooks/kiorex (forwarded)
 Rx->>Rx: POST /prescriptions/:id/verify, interaction and stock checks
 Rx->>Rx: POST /dispensings, signoff, complete (single dispense)
 Rx-->>X: DispenseCompleted / OrderReady
 else none bound
 RL->>RL: recorded and parked, never broadcast
 end
 C-->>X: PrescriptionCancelled or Superseded
 X->>RL: forwarded to the bound pharmacy (replayable)
 Note over X,Rx: controlled drugs always blocked
```

Differences and findings:

- As-built relay matches the intended model for choice-bound relay and no broadcast (webhooks.service.ts case PrescriptionIssued).
- No managed signing in the relay: Kiorex cannot sign (PROVIDER_WIRING: E16 e-signature NOT WIRED by decision); Clinic signing is BUILT with all flags OFF and no key, so trust level remains HMAC attestation only.
- Dental is an intended gated issuer; DentalPrescriptionIssued is a dental-local event (not in contracts) and no Kiorex or Pharmacy consumer exists.
- PrescriptionSuperseded: producer found only by constant reference (indirect); verify the emission path before relying on it.
- Partial fulfilment is modelled in erx-core (PARTIALLY_DISPENSED) and Pharmacy has a 'partial' queue, but the cross-product partial path was not exercised in this audit.

| Stage | Engines | Entry points (verified routes) | Events |
|---|---|---|---|
| S1 Doctor signs and issues (immutable version) | E16 E12 E22 | `POST /encounters/:id/prescription/send`; `POST /encounters/:id/prescription/handoff`; `GET /encounters/:id/prescription/state` | `PrescriptionIssued` `PRESCRIPTION_SHARED` |
| S2 Cancel or supersede | E16 | `POST /encounters/:id/prescription/cancel` | `PrescriptionCancelled` `PrescriptionSuperseded` |
| S3 Kiorex vault copy and pharmacy choice (explicit, no broadcast) | E36 E19 E47 | `GET /me/prescriptions`; `PUT /me/prescriptions/:id/pharmacy` | `PrescriptionPharmacyChosen` |
| S4 Relay to the bound pharmacy | E46 E16 | `POST /webhooks/kiorly`; `GET /admin/rx-relay` | none |
| S5 Pharmacy receives and verifies | E16 E22 E26 | `POST /webhooks/kiorex`; `POST /prescriptions/:id/verify`; `POST /prescriptions/manual` | none |
| S6 Credentialed pharmacist signs off, single dispense | E16 E22 E26 E44 | `POST /dispensings`; `POST /dispensings/:id/signoff`; `POST /dispensings/:id/complete` | `DispenseCompleted` |
| S7 Order status back to Kiorex (pickup or delivery) | E25 E28 | `POST /kiorex-orders/:id/ready`; `POST /kiorex-orders/:id/out-for-delivery`; `POST /kiorex-orders/:id/reject` | `OrderReady` `OrderOutForDelivery` `OrderRejected` |
| S8 Kiorex pharmacy order and cancel | E25 E30 | `POST /pharmacy/orders`; `POST /pharmacy/orders/:id/cancel` | none |

Failure scenarios: 11; with a candidate test pointer: 11; with none: 0. Safety gates: Controlled-drug eRx blocked (erx-core controlledBlockers); Managed signing, trust enforcement and legal claims stay OFF without key custody and counsel; Credentialed pharmacist sign-off before dispense; No broadcast: delivery only to a patient-chosen pharmacy.

#### F4: lab - Laboratory: order to release

Modes: standalone lab intake; integrated (Clinic electronic order, Kiorex relay); Nurse sample custody; external order. Engines: E02, E03, E10, E11, E13, E14, E15, E17, E18, E19, E20, E22, E23, E24, E25, E26, E27, E28, E29, E38, E44, E45, E46, E47, E48, E49, E50.

Intended:

```mermaid
flowchart TD
 A[Clinic order or other authorized origin] --> B[Electronic order version]
 B --> C[Kiorex relay to selected lab or standalone intake]
 C --> D[Verify patient, order, consent]
 D --> E[Collection scheduling and sample collection]
 E --> F[Barcode and accession]
 F --> G[Worklist and analyzer gateway]
 G --> H[Result and QC]
 H --> I{Critical value?}
 I -->|Yes| J[Escalation and acknowledgment]
 I -->|No| K[Credentialed validation]
 J --> K
 K --> L[Release report with opaque verification reference]
 L --> M[Authorized referring clinic and patient vault]
 L --> N[Notify patient]
 L --> P[Correction or revocation]
```

As built:

```mermaid
sequenceDiagram
 participant C as Clinic
 participant KX as Kiorex webhook route
 participant L as Lab API
 participant An as Analyzer (simulated or fixture)
 C->>C: POST /clinical/lab-orders (electronic order version)
 C-->>KX: LabOrderIssued / Cancelled / Superseded (signed)
 KX->>KX: lab.onClinicOrderEvent (kept for the LINKED patient, patient picks lab)
 KX-->>L: POST /integration/v1/lab-order-events
 L->>L: order accessioned, specimens, worklist
 An-->>L: results (simulator or HL7 fixture only)
 L->>L: POST /results, tech-validate, medical-validate (two validations)
 alt critical value
 L-->>KX: LabCriticalEscalated (ids and level, no values)
 KX-->>C: forwardToClinic
 C-->>KX: LabCriticalAcknowledged
 KX-->>L: relayCriticalAck (stops escalation)
 end
 L-->>KX: LabResultReleased, LabStructuredResultsShared (consent + wallet flag)
 KX-->>C: forwardToClinic (doctor sees the result)
 L-->>KX: LabReportRevoked, LabReportCorrected as needed
```

Differences and findings:

- LabReportCorrected, LabOrderCreated, LabInvoiceIssued and LabPaymentRecorded are emitted by Lab but have no Kiorex or Clinic handler (acknowledged by the default route; LOCAL_EVENT_TYPES keeps them local).
- Analyzer integration is simulator or fixture only; no hardware evidence (handbook 03).
- The Clinic lab-results handler switches on LabOrderStatusChanged, LabResultReleased, LabStructuredResultsShared, LabCriticalEscalated and LabReportRevoked; LabReportCorrected is absent from that switch, so a correction does not reach the Clinic through an event.
- LabFacilityRecordUpdated is a signed REST call (POST /lab/facility-records), not a registered event.

| Stage | Engines | Entry points (verified routes) | Events |
|---|---|---|---|
| S1 Clinic issues electronic lab order | E15 E19 | `POST /clinical/lab-orders` | `LabOrderIssued` `LabOrderCancelled` `LabOrderSuperseded` |
| S2 Nurse hands collected sample to a lab | E28 E15 | none (event or internal path) | `LabOrderPlaced` |
| S3 Kiorex relay to the selected lab | E46 E36 | `POST /webhooks/kiorly`; `POST /webhooks/lab` | none |
| S4 Lab intake of electronic order events | E15 E45 | `POST /integration/v1/lab-order-events` | `LabOrderCreated` |
| S5 Results, QC, validation | E17 E22 | `POST /results`; `POST /results/:id/tech-validate`; `POST /results/:id/medical-validate`; `POST /qc/runs` | `LabOrderStatusChanged` |
| S6 Critical value escalation and acknowledgement | E22 E38 | `POST /critical-alerts/:id/ack`; `POST /clinical/lab-orders/critical/:id/acknowledge` | `LabCriticalEscalated` `LabCriticalAcknowledged` |
| S7 Release with correction / revocation | E17 E47 | none (event or internal path) | `LabResultReleased` `LabReportCorrected` `LabReportRevoked` `LabStructuredResultsShared` |
| S8 Referring clinic and patient vault | E12 E19 | `GET /clinical/lab-orders/patients/:patientId/results` | none |
| S9 Billing and payment record (separate from release) | E29 E31 | none (event or internal path) | `LabInvoiceIssued` `LabPaymentRecorded` |

Failure scenarios: 11; with a candidate test pointer: 11; with none: 0. Safety gates: No automatic release based on payment, AI inference or device data alone; Results travel to Kiorex only under consent and as ids for critical events; Clinical AI disabled by default.

#### F5: radiology - Radiology: referral to released report

Modes: standalone center intake; integrated department; Clinic referral via Kiorex relay. Engines: E02, E03, E06, E07, E09, E10, E11, E12, E13, E15, E17, E18, E19, E20, E22, E23, E24, E36, E37, E38, E44, E45, E46, E47, E48, E49, E50.

Intended:

```mermaid
flowchart TD
 A[Credentialed doctor issues imaging referral] --> B[Versioned referral and consent]
 B --> C[Selected imaging center or standalone intake]
 C --> D[Verify referral, schedule modality]
 D --> E[Safety screening]
 E --> F{Approved?}
 F -->|No| G[Clinical review or decline]
 F -->|Yes| H[Perform examination]
 H --> I[Modality to tenant PACS and DICOM study]
 I --> J[Radiologist interprets and validates]
 J --> K[Release report]
 K --> L[Authorized referring clinician]
 K --> M[Kiorex read-through patient report and viewer]
 K --> N[Escalate critical finding when applicable]
```

As built:

```mermaid
sequenceDiagram
 participant C as Clinic
 participant KX as Kiorex
 participant R as Radiology API
 participant PACS as PACS (fixture Orthanc)
 C-->>KX: RadiologyReferralIssued (signed webhook, contracts 1.19.0)
 KX->>KX: imaging.onReferralEvent (kept for LINKED patient)
 R->>R: POST /v1/referrals (claim, confirm), consent and trust checked
 R->>R: POST /v1/exams/:id/screen, schedule, start
 R->>PACS: upload, DICOMweb (FIXTURE_TESTED on local Orthanc only)
 R->>R: report draft, sign, peer review if required, release
 R-->>KX: RadiologyReportReleased (outbox, routed on /webhooks/radiology)
 KX-->>C: not relayed: Clinic receives no RadiologyReportReleased event
 R-->>KX: RadiologyCriticalFindingEscalated
 KX->>KX: read-through viewer, scoped short-lived image access
 Note over R,KX: radiology events are consumed on /webhooks/radiology, per the route comment they are NOT routed on /webhooks/kiorly
```

Differences and findings:

- Radiology and Dental are BUILT and pushed but not deployed; no tenant PACS or modality exists; PACS is FIXTURE_TESTED on a local Orthanc, Drive export on a mock.
- RadiologyReportReleased and RadiologyCriticalFindingEscalated are deliberately not routed on the Clinic-signed /webhooks/kiorly route (forgery guard) and are handled on the radiology route.
- Radiology has 15 domain events in radiology-domain; only 2 are registered in contracts. The other 13 are local and unregistered by design (not emitted to Kiorex).
- The referring Clinic gets the released report through patient read-through and the Radiology API, not through a Clinic event handler.

| Stage | Engines | Entry points (verified routes) | Events |
|---|---|---|---|
| S1 Clinic issues versioned imaging referral with consent | E18 E19 | none (event or internal path) | `RadiologyReferralIssued` `RadiologyReferralCancelled` `RadiologyReferralSuperseded` |
| S2 Kiorex keeps referral for the LINKED patient | E18 E36 | `GET /me/imaging/referrals`; `POST /webhooks/kiorly` | none |
| S3 Radiology accepts referral, verifies, schedules | E13 E18 | `POST /v1/referrals`; `POST /v1/referrals/claim`; `POST /v1/referrals/:id/confirm`; `POST /v1/exams/:id/schedule` | none |
| S4 Safety screening | E22 | `POST /v1/exams/:id/screen`; `POST /v1/exams/:id/identity` | none |
| S5 Perform, acquire, study to PACS | E45 E47 | `POST /v1/exams/:id/start`; `POST /v1/exams/:id/acquisition`; `POST /v1/exams/:id/upload`; `POST /v1/exams/:id/image-access` | none |
| S6 Radiologist reports, signs, releases | E17 E44 | `PUT /v1/reports/:id/draft`; `POST /v1/reports/:id/sign`; `POST /v1/reports/:id/release`; `POST /v1/reports/:id/amend` | `RadiologyReportReleased` |
| S7 Critical finding escalation | E22 E38 | `POST /v1/reports/:id/critical`; `POST /v1/critical/:id/acknowledge` | `RadiologyCriticalFindingEscalated` |
| S8 Patient read-through report and viewer (nothing stored on Kiorex) | E36 E47 | `GET /me/imaging/reports`; `GET /me/imaging/reports/:facilityId/:reportId` | none |

Failure scenarios: 10; with a candidate test pointer: 10; with none: 0. Safety gates: PACS (DICOMweb), edge gateway and Drive export stay gated until vendor and hardware proof; Entire PACS data is never copied to Kiorex; No release based on payment.

#### F6: payment - Payment: initiation, verified outcome, ledger, reconciliation

Modes: marketplace deposit and orders (Kiorex Pay); standalone provider payments (per product); mock only: no real PSP is live (FD-04). Engines: E02, E03, E07, E24, E25, E29, E30, E31, E32, E33, E34, E35, E38, E44, E45, E46, E48, E49, E50.

Intended:

```mermaid
sequenceDiagram
 participant U as Customer
 participant P as Kiorex or Kiorly product
 participant E as E30 Pay
 participant PSP as Licensed PSP
 participant L as E31 Ledger
 participant R as E32 Reconcile
 U->>P: Confirm payable order
 P->>E: Create intent with idempotency key
 E->>PSP: Initiate supported tender
 PSP-->>E: Signed provider outcome
 E->>E: Verify signature, amount, currency, replay
 E->>L: Record authoritative financial posting
 L-->>P: Payment state and receipt
 PSP-->>R: Settlement or bank evidence
 R->>L: Match, review discrepancies
 R->>R: Approve settlement when lawful
```

As built:

```mermaid
sequenceDiagram
 participant U as Customer
 participant K as Kiorex API
 participant PAY as Pay service (mock PSP adapters)
 participant LG as Pay ledger
 participant C as Clinic
 participant F as Finance (ops)
 U->>K: POST /bookings/:id/deposit-checkout
 K->>PAY: PaymentIntent CREATED (idempotent)
 PAY-->>K: POST /pay/webhooks/:psp (signed, replay-guarded)
 PAY->>PAY: verify, then CAPTURED or FAILED
 PAY->>LG: ledger entries (patient credit, provider credit, platform revenue kept separate)
 PAY-->>C: outbox kiorly.deposit_paid job (signed REST, not a registered event)
 C->>C: POST /marketplace/v1/bookings/:ref/deposit-paid
 F->>PAY: POST /admin/payments/matching/ipn, queue, confirm (maker-checker)
 F->>PAY: POST /admin/payouts/run (bank-only payouts)
 Note over PAY,C: money events travel as signed REST jobs (kiorly.* outbox job types), so the contract index registers only RefundDestinationChosen and provider-credit events
```

Differences and findings:

- Pay is BUILT on mock providers only; no real PSP, no real transfer; counsel gate on funds flow stays (founder direction 26 Nov).
- Platform money notifications to Kiorly use outbox job types (kiorly.deposit_paid, kiorly.payout_recorded, kiorly.commission_collection, kiorly.commission_rate, kiorly.reviews_sync, kiorly.record_share_consent, nurse_lab.status_push) that are signed REST commands, not contract events. They are intentionally outside the events index and covered by OpenAPI marketplace routes.
- Platform pay.* outbox jobs (pay.order_captured, pay.deposit_captured, pay.refund_requested, pay.refund_settled, pay.review_resolved, pay.corporate_move, pay.refund_credit_expired) are internal jobs.
- Lab and Clinic keep their own payment tables; Lab emits LabPaymentRecorded and LabInvoiceIssued with no consumer.
- E31 and E32 are Kiorex-platform logic; Pharmacy, Lab, Radiology and Dental have ledger-like code but no reconciliation or settlement engine.

| Stage | Engines | Entry points (verified routes) | Events |
|---|---|---|---|
| S1 Create intent with idempotency key; hosted checkout | E30 E24 | `POST /pay/links/:token/checkout`; `POST /bookings/:id/deposit-checkout` | none |
| S2 Verified PSP outcome (signature, amount, currency, replay) | E30 E45 | `POST /pay/webhooks/:psp` | none |
| S3 Authoritative posting to the pay ledger and notify the product | E31 E46 | `POST /marketplace/v1/deposit-links/:token/paid` | none |
| S4 Refund and destination choice | E30 E31 | `POST /admin/payments/refund` | `RefundDestinationChosen` |
| S5 Held for review (unsafe abort, mismatch) and release or refund | E44 E32 | `GET /admin/payments/held-for-review`; `POST /admin/payments/:paymentId/review/release`; `POST /admin/payments/:paymentId/review/refund` | none |
| S6 Bank / IPN matching with maker-checker | E32 E44 | `POST /admin/payments/matching/ipn`; `GET /admin/payments/matching/queue`; `POST /admin/payments/matching/:id/confirm` | none |
| S7 Provider payouts (bank-only) | E32 E31 | `POST /admin/payouts/run`; `POST /marketplace/v1/payouts` | none |
| S8 Commission charges, collection and statements | E35 E31 | `POST /marketplace/v1/commission-collections`; `GET /admin/commissions/reconciliation` | `COMMISSION_CHARGE_CREATED` `COMMISSION_CHARGE_REVERSED` `COMMISSION_CHARGE_STATUS_CHANGED` `CommissionAdjusted` |
| S9 Provider credit wallet (closed loop, separate from patient credit) | E31 | none (event or internal path) | `ProviderCreditGranted` `ProviderCreditConsumed` `ProviderCreditExpired` |

Failure scenarios: 12; with a candidate test pointer: 12; with none: 0. Safety gates: No real transfer without a licensed provider and approved funds flow; Never mark success on a mock response in a real environment (mode guard); Clinical state and payment state are separate machines; Unset rates and fees produce no invented charge.

### Clinical and financial state machines (kept separate)

Clinical machines never read payment status to change a clinical result. The deposit path reads the appointment status (deposit-settlement.service) to decide settlement; the reverse direction (payment failure changing a clinical state) was not found. Unsafe home-visit abort moves the booking to CANCELLED and the deposit to HOLD_FOR_REVIEW, not to NO_SHOW (booking-state.ts).

**Clinical state**

Kiorex booking intent (follows the Clinic appointment) (source `kiorex-platform/apps/api/src/booking/booking-state.ts`):

```mermaid
stateDiagram-v2
 [*] --> INTENT
 INTENT --> HELD
 INTENT --> EXPIRED
 INTENT --> CANCELLED
 HELD --> PENDING_CLINIC
 HELD --> CONFIRMED
 HELD --> EXPIRED
 HELD --> CANCELLED
 PENDING_CLINIC --> CONFIRMED
 PENDING_CLINIC --> EXPIRED
 PENDING_CLINIC --> CANCELLED
 CONFIRMED --> CHECKED_IN
 CONFIRMED --> COMPLETED
 CONFIRMED --> NO_SHOW
 CONFIRMED --> CANCELLED
 CHECKED_IN --> COMPLETED
 CHECKED_IN --> CONFIRMED : CHECK_IN_REVERTED
 CHECKED_IN --> CANCELLED
 COMPLETED --> [*]
 NO_SHOW --> [*]
 CANCELLED --> [*]
 EXPIRED --> [*]
```

Prescription lifecycle (erx-core, one machine for every product) (source `kiorex-erx-core/src/lifecycle.ts`):

```mermaid
stateDiagram-v2
 [*] --> DRAFT
 DRAFT --> ISSUED : ISSUE
 DRAFT --> CANCELLED : CANCEL
 ISSUED --> PARTIALLY_DISPENSED : DISPENSE_PARTIAL
 ISSUED --> DISPENSED : DISPENSE_COMPLETE
 ISSUED --> EXPIRED : EXPIRE
 ISSUED --> CANCELLED : CANCEL
 ISSUED --> REVOKED : REVOKE
 ISSUED --> SUPERSEDED : SUPERSEDE
 PARTIALLY_DISPENSED --> PARTIALLY_DISPENSED : DISPENSE_PARTIAL
 PARTIALLY_DISPENSED --> DISPENSED : DISPENSE_COMPLETE
 PARTIALLY_DISPENSED --> EXPIRED : EXPIRE
 PARTIALLY_DISPENSED --> CANCELLED : CANCEL
 PARTIALLY_DISPENSED --> REVOKED : REVOKE
 DISPENSED --> [*]
 EXPIRED --> [*]
 CANCELLED --> [*]
 REVOKED --> [*]
 SUPERSEDED --> [*]
```

Lab order status (clinical and operational, never driven by payment) (source `kiorly-lab/apps/api/prisma/schema.prisma`):

```mermaid
stateDiagram-v2
 [*] --> DRAFT
 DRAFT --> AWAITING_COLLECTION
 AWAITING_COLLECTION --> COLLECTED
 COLLECTED --> IN_LAB
 IN_LAB --> PARTIALLY_RESULTED
 IN_LAB --> AWAITING_VALIDATION
 PARTIALLY_RESULTED --> AWAITING_VALIDATION
 AWAITING_VALIDATION --> VALIDATED
 VALIDATED --> RELEASED
 DRAFT --> CANCELLED
 AWAITING_COLLECTION --> CANCELLED
 RELEASED --> [*]
 CANCELLED --> [*]
```

Lab result status (source `kiorly-lab/apps/api/prisma/schema.prisma`):

```mermaid
stateDiagram-v2
 [*] --> ENTERED
 ENTERED --> TECH_VALIDATED
 TECH_VALIDATED --> MEDICAL_VALIDATED
 MEDICAL_VALIDATED --> RELEASED
 RELEASED --> CORRECTED
 ENTERED --> REJECTED
 ENTERED --> ENTERED_IN_ERROR
 RELEASED --> ENTERED_IN_ERROR
 CORRECTED --> [*]
 REJECTED --> [*]
 ENTERED_IN_ERROR --> [*]
```

Pharmacy dispensing (source `kiorly-pharmacy/apps/api/prisma/schema.prisma`):

```mermaid
stateDiagram-v2
 [*] --> DRAFT
 DRAFT --> VALIDATED
 VALIDATED --> RESERVED
 RESERVED --> SIGNED_OFF
 SIGNED_OFF --> DISPENSED
 DRAFT --> CANCELLED
 VALIDATED --> CANCELLED
 RESERVED --> CANCELLED
 DISPENSED --> [*]
 CANCELLED --> [*]
```

**Financial state**

Payment intent and refund (Kiorex Pay) (source `kiorex-platform/apps/api/prisma/schema.prisma`):

```mermaid
stateDiagram-v2
 [*] --> CREATED
 CREATED --> CAPTURED : verified PSP outcome
 CREATED --> FAILED
 CAPTURED --> PARTIALLY_REFUNDED
 CAPTURED --> REFUNDED
 PARTIALLY_REFUNDED --> REFUNDED
 FAILED --> [*]
 REFUNDED --> [*]
 state "Refund" as RF {
  [*] --> REQUESTED
  REQUESTED --> SETTLED
  REQUESTED --> FAILED_REFUND
 }
```

### Readiness board

Dimensions are independent and never averaged. `tests` uses the Phase 0 evidence class (FIXTURE_TESTED = tested locally this programme); engines with UNVERIFIED have test files but no recorded run. `deployed` counts the products the handbook records as deployed (kx-test or the live Clinic). SIGNED_IN_VERIFIED is UNVERIFIED for every engine: nobody signed in during this audit.

| Engine | Build | Adopted / required | Tests | Deployed | Activation | Clinical | Vendor | Legal | Blockers |
|---|---|---|---|---|---|---|---|---|---|
| E01 Identity/Authentication | BUILT | 8/8 | FIXTURE_TESTED | DEPLOYED | UNVERIFIED | NOT_APPLICABLE | NOT_APPLICABLE | NOT_APPLICABLE | Passport MFA policy switch is founder-only (launch guide s16); per-product auth modules duplicated (inventory note) |
| E02 Authorization | BUILT | 8/8 | FIXTURE_TESTED | DEPLOYED | UNVERIFIED | NOT_APPLICABLE | NOT_APPLICABLE | NOT_APPLICABLE | no shared ABAC/policy engine; Clinic roles not permissions |
| E03 Multi-Tenancy | BUILT | 8/8 | FIXTURE_TESTED | DEPLOYED | UNVERIFIED | NOT_APPLICABLE | NOT_APPLICABLE | NOT_APPLICABLE | WhatsAppContactWindow has no tenant column; OtpChallenge pre-auth; cross-tenant B2B tables need their own authorisation tests (TEST_EVIDENCE) |
| E04 Organization Management | BUILT | 8/8 | FIXTURE_TESTED | DEPLOYED | UNVERIFIED | NOT_APPLICABLE | NOT_APPLICABLE | NOT_APPLICABLE | none recorded |
| E05 Module and Vertical Registry | BUILT | 6/6 | FIXTURE_TESTED | DEPLOYED | UNVERIFIED | NOT_APPLICABLE | NOT_APPLICABLE | NOT_APPLICABLE | none recorded |
| E06 Entitlement and Feature Flag | BUILT | 7/7 | FIXTURE_TESTED | DEPLOYED | UNVERIFIED | NOT_APPLICABLE | NOT_APPLICABLE | NOT_APPLICABLE | flag gate copied three times (G-03) |
| E07 Configuration | BUILT | 8/8 | FIXTURE_TESTED | DEPLOYED | UNVERIFIED | NOT_APPLICABLE | NOT_APPLICABLE | NOT_APPLICABLE | none recorded |
| E08 Localization | BUILT | 8/8 | FIXTURE_TESTED | DEPLOYED | UNVERIFIED | NOT_APPLICABLE | NOT_APPLICABLE | NOT_APPLICABLE | none recorded |
| E09 Provider Onboarding | BUILT | 7/7 | FIXTURE_TESTED | DEPLOYED | UNVERIFIED | NOT_APPLICABLE | BLOCKED | NOT_APPLICABLE | licence verification vendor or EMS/EDA/MOH access (PROVIDER_WIRING) |
| E10 Patient Identity | BUILT | 7/7 | FIXTURE_TESTED | DEPLOYED | SIMULATED | NOT_APPLICABLE | BLOCKED | BLOCKED | PDPL counsel; licensed NID verification partner |
| E11 Patient Management | BUILT | 7/7 | FIXTURE_TESTED | DEPLOYED | UNVERIFIED | NOT_APPLICABLE | NOT_APPLICABLE | NOT_APPLICABLE | none recorded |
| E12 Clinical Records | BUILT | 5/5 | FIXTURE_TESTED | DEPLOYED | UNVERIFIED | UNVERIFIED | NOT_APPLICABLE | NOT_APPLICABLE | Clinic FHIR export absent |
| E13 Scheduling | BUILT | 6/6 | FIXTURE_TESTED | DEPLOYED | UNVERIFIED | NOT_APPLICABLE | NOT_APPLICABLE | NOT_APPLICABLE | none recorded |
| E14 Queue Management | BUILT | 6/6 | FIXTURE_TESTED | DEPLOYED | UNVERIFIED | NOT_APPLICABLE | NOT_APPLICABLE | NOT_APPLICABLE | none recorded |
| E15 Clinical Order Engine | BUILT | 7/7 | FIXTURE_TESTED | DEPLOYED | UNVERIFIED | NOT_APPLICABLE | NOT_APPLICABLE | NOT_APPLICABLE | none recorded |
| E16 Prescription Engine | BUILT | 4/4 | FIXTURE_TESTED | DEPLOYED | BLOCKED | BLOCKED | BLOCKED | BLOCKED | managed KMS key (paid) and SDK wiring; counsel on legal meaning of signature |
| E17 Diagnostic Results | BUILT | 5/5 | FIXTURE_TESTED | DEPLOYED | UNVERIFIED | BLOCKED | NOT_APPLICABLE | NOT_APPLICABLE | pathologist and regulator review (Lab); radiologist sign-off policy (Radiology) |
| E18 Referral | BUILT | 6/6 | FIXTURE_TESTED | DEPLOYED | UNVERIFIED | NOT_APPLICABLE | NOT_APPLICABLE | NOT_APPLICABLE | none recorded |
| E19 Consent and Data Sharing | BUILT | 7/7 | FIXTURE_TESTED | DEPLOYED | UNVERIFIED | NOT_APPLICABLE | NOT_APPLICABLE | BLOCKED | no single consent engine; PatientConsentRevoked has no emission site; PDPL counsel |
| E20 Clinical Terminology | BUILT | 7/7 | FIXTURE_TESTED | DEPLOYED | UNVERIFIED | NOT_APPLICABLE | NOT_APPLICABLE | BLOCKED | LOINC licence controls not verified (handbook 03); no ICD/SNOMED service |
| E21 Care Pathway | BUILT | 4/4 | FIXTURE_TESTED | DEPLOYED | UNVERIFIED | UNVERIFIED | NOT_APPLICABLE | NOT_APPLICABLE | care plans only for home/nurse; foundation |
| E22 Clinical Safety | BUILT | 7/7 | FIXTURE_TESTED | DEPLOYED | UNVERIFIED | BLOCKED | NOT_APPLICABLE | NOT_APPLICABLE | rule approval and versioning workflow not proven in Clinic; Pharmacy rule approval OFF |
| E23 Catalog | BUILT | 7/7 | FIXTURE_TESTED | DEPLOYED | UNVERIFIED | NOT_APPLICABLE | NOT_APPLICABLE | NOT_APPLICABLE | none recorded |
| E24 Pricing | BUILT | 8/8 | FIXTURE_TESTED | DEPLOYED | UNVERIFIED | NOT_APPLICABLE | NOT_APPLICABLE | NOT_APPLICABLE | none recorded |
| E25 Commerce Order | BUILT | 5/5 | FIXTURE_TESTED | DEPLOYED | UNVERIFIED | NOT_APPLICABLE | NOT_APPLICABLE | NOT_APPLICABLE | none recorded |
| E26 Inventory | BUILT | 5/5 | FIXTURE_TESTED | DEPLOYED | UNVERIFIED | NOT_APPLICABLE | NOT_APPLICABLE | NOT_APPLICABLE | none recorded |
| E27 Procurement | BUILT | 4/4 | FIXTURE_TESTED | DEPLOYED | UNVERIFIED | NOT_APPLICABLE | NOT_APPLICABLE | NOT_APPLICABLE | none recorded |
| E28 Fulfillment | BUILT | 4/4 | FIXTURE_TESTED | DEPLOYED | UNVERIFIED | NOT_APPLICABLE | NOT_APPLICABLE | NOT_APPLICABLE | none recorded |
| E29 Billing and Invoicing | BUILT | 7/7 | FIXTURE_TESTED | DEPLOYED | UNVERIFIED | NOT_APPLICABLE | NOT_APPLICABLE | NOT_APPLICABLE | none recorded |
| E30 Kiorly Pay | BUILT | 7/7 | FIXTURE_TESTED | DEPLOYED | SIMULATED | NOT_APPLICABLE | BLOCKED | BLOCKED | licensed PSP agreements; counsel on funds flow (founder direction 26 Nov 2026) |
| E31 Financial Ledger | BUILT | 7/7 | FIXTURE_TESTED | DEPLOYED | UNVERIFIED | NOT_APPLICABLE | NOT_APPLICABLE | BLOCKED | single ledger invariants suite across products not run (Gate D not passed) |
| E32 Reconciliation and Settlement | BUILT | 7/7 | FIXTURE_TESTED | DEPLOYED | BLOCKED | NOT_APPLICABLE | BLOCKED | BLOCKED | bank AIS/camt.053 agreement and consent; counsel gate for maker-checker settlement |
| E33 Subscription | BUILT | 7/7 | FIXTURE_TESTED | DEPLOYED | UNVERIFIED | NOT_APPLICABLE | NOT_APPLICABLE | NOT_APPLICABLE | none recorded |
| E34 Insurance and Claims | BUILT | 7/7 | FIXTURE_TESTED | DEPLOYED | BLOCKED | NOT_APPLICABLE | BLOCKED | NOT_APPLICABLE | no insurer connectivity; port and contracts only (FOUNDATION_ONLY) |
| E35 Commission and Revenue Sharing | BUILT | 5/5 | FIXTURE_TESTED | DEPLOYED | BLOCKED | NOT_APPLICABLE | NOT_APPLICABLE | BLOCKED | counsel gate and FD-10 (inventory) |
| E36 Marketplace | BUILT | 6/6 | FIXTURE_TESTED | DEPLOYED | UNVERIFIED | NOT_APPLICABLE | NOT_APPLICABLE | NOT_APPLICABLE | none recorded |
| E37 Search | BUILT | 1/1 | FIXTURE_TESTED | DEPLOYED | UNVERIFIED | NOT_APPLICABLE | NOT_APPLICABLE | NOT_APPLICABLE | none recorded |
| E38 Notification | BUILT | 8/8 | FIXTURE_TESTED | DEPLOYED | SIMULATED | NOT_APPLICABLE | BLOCKED | NOT_APPLICABLE | real SMS/WhatsApp/email/push providers (FD-04); FCM/APNs credentials |
| E39 Communication | BUILT | 5/5 | FIXTURE_TESTED | DEPLOYED | SIMULATED | NOT_APPLICABLE | BLOCKED | NOT_APPLICABLE | WhatsApp and video providers mocked |
| E40 CRM and Engagement | BUILT | 4/4 | FIXTURE_TESTED | DEPLOYED | BLOCKED | NOT_APPLICABLE | NOT_APPLICABLE | BLOCKED | marketing launch-locked until counsel signs; every growth money/messaging feature launch-locked (CLAUDE.md growth block) |
| E41 Ratings and Reputation | BUILT | 2/2 | FIXTURE_TESTED | DEPLOYED | UNVERIFIED | NOT_APPLICABLE | NOT_APPLICABLE | NOT_APPLICABLE | none recorded |
| E42 AI Orchestration | BUILT | 3/3 | FIXTURE_TESTED | DEPLOYED | SIMULATED | BLOCKED | NOT_APPLICABLE | NOT_APPLICABLE | clinical AI forced OFF by manifest rule; no agent registry or evaluation harness |
| E43 Knowledge and RAG | PLANNED | 0/0 | FIXTURE_TESTED | NOT_APPLICABLE | PLANNED | NOT_APPLICABLE | NOT_APPLICABLE | NOT_APPLICABLE | no indexed, access-controlled RAG; only the reference primitive (@kiorex/engines rag) |
| E44 Workflow and Business Rules | BUILT | 7/7 | FIXTURE_TESTED | DEPLOYED | UNVERIFIED | NOT_APPLICABLE | NOT_APPLICABLE | NOT_APPLICABLE | none recorded |
| E45 Integration and Interoperability | BUILT | 8/8 | FIXTURE_TESTED | DEPLOYED | SIMULATED | NOT_APPLICABLE | BLOCKED | NOT_APPLICABLE | PACS vendor, modality/Edge listener, analyzer hardware validation; Google OAuth client for Drive export |
| E46 Event and Messaging | BUILT | 8/8 | FIXTURE_TESTED | DEPLOYED | UNVERIFIED | NOT_APPLICABLE | NOT_APPLICABLE | NOT_APPLICABLE | no single replay authorisation path |
| E47 Document and Media | BUILT | 7/7 | FIXTURE_TESTED | DEPLOYED | SIMULATED | NOT_APPLICABLE | BLOCKED | NOT_APPLICABLE | malware scanner (clamd) not deployed; port FIXTURE_TESTED; upload scanning wired only behind KX_WIRE_MALWARE (OFF) |
| E48 Audit and Compliance | BUILT | 8/8 | FIXTURE_TESTED | DEPLOYED | UNVERIFIED | NOT_APPLICABLE | NOT_APPLICABLE | NOT_APPLICABLE | none recorded |
| E49 Reporting and Analytics | BUILT | 7/7 | FIXTURE_TESTED | DEPLOYED | UNVERIFIED | NOT_APPLICABLE | NOT_APPLICABLE | NOT_APPLICABLE | none recorded |
| E50 Observability | BUILT | 8/8 | FIXTURE_TESTED | DEPLOYED | UNVERIFIED | NOT_APPLICABLE | NOT_APPLICABLE | NOT_APPLICABLE | no workspace-wide OTel or SLO stack; Gate F operations not passed |

### Prioritised gaps

| Id | Pri | Gap | Owner | Prerequisites | Risk | Acceptance | Effort |
|---|---|---|---|---|---|---|---|
| G-P0-01 | P0 | Lab report corrections do not reach the ordering Clinic by event | Lab lead + Clinic lead (Kiorex route owner for relay) | decision: correction travels as LabReportCorrected relay or as a LabStructuredResultsShared re-send | A doctor keeps acting on a superseded result; patient-safety class | Clinic lab-results handler has a LabReportCorrected case (or documented alternative) with an idempotent update; Kiorex route forwards it like LabReportRevoked; test: release, correct, assert Clinic shows corrected version and the old one marked superseded | M (3-5 days) |
| G-P0-02 | P0 | Consent revocation is not published (PatientConsentRevoked has no emission site) | Clinic lead + Kiorex platform lead | consent source-of-truth decision (per product vs Kiorex vault) | Revoked consent may keep data flowing on relay paths; privacy and regulatory exposure (Gate G) | Clinic emits PatientConsentRevoked in the revoking transaction; Kiorex, Lab, Radiology and Pharmacy stop relays and viewer tokens on receipt, with a test per path; revoked-consent negative test per flows F1, F3, F4, F5 | L (2-3 weeks incl. propagation tests) |
| G-P0-03 | P0 | WAITLIST_OFFER (wire-live) has no Kiorex handler for Clinic-originated offers | Kiorex platform lead | confirm whether Clinic autofill offers are meant to reach Kiorex patients | Freed slot not offered through the marketplace waitlist, or silent loss; booking funnel | either a route case with a test, or the contract status changed to documented ACK-only with an ADR; e2e 12-waitlist exercises the Clinic-originated path | S (1-2 days) |
| G-P0-04 | P0 | Phase 0 gates D, F and G unmet: financial invariants suite, operations (restore, rollback, capacity), regulatory | Founder + SRE + counsel | counsel engagement; isolated staging stack | NO-GO verdict stands; any production claim is unsupported | shared ledger invariants suite runs green over Clinic, Pharmacy and Lab; restore and rollback drills on the real deploy path with RTO/RPO measured; regulatory matrix items closed or accepted by counsel in writing | L (multi-week, external dependencies) |
| G-P1-01 | P1 | Contract pins lag the contracts index (Platform, Pharmacy, Lab pin 1.21.0; index 1.25.0) | Each product lead; contracts owner | contracts 1.25.0 published to the vendor tarball channel | Producers and consumers validate against different schemas; silent drift | all consumers pin the same minor; contracts-compat test fails when a pin lags more than one minor | S-M (2-4 days) |
| G-P1-02 | P1 | 17 registered events have no emission site (contract-only or constants-only) | Event owners per engine (see registry) | decide per event: emit, retire, or mark documented-future | Consumers wait for events that never come; false confidence from the registry count | each event either has an emit site and test or carries a documented disposition ADR; fitness check passes with no UNCLASSIFIED disposition | M (1 week triage, then per-event) |
| G-P1-03 | P1 | Registry producer metadata incomplete (Pharmacy and Lab also emit ReferralLink*; Radiology 13 and Dental 11 domain events unregistered) | Contracts owner | decision on which local events deserve a contract | Consumers cannot discover real producers; privacy review skipped for unregistered payloads | index lists every cross-product producer; local-only domain events documented as local in a registry file | S-M |
| G-P1-04 | P1 | Duplicated outbox, audit and flag-gate implementations remain (G-02, G-03) | Phase 0 engine children | shared runner parity test in Clinic | Fix-in-one-place defects; divergent retry and DLQ semantics | Clinic and Kiorex adopt shared audit-chain, inbox-runner and flag-gate or record an ADR waiver; arch-baseline numbers drop | L |
| G-P1-05 | P1 | Idempotent inbox and DLQ replay are not uniform (Clinic own inbox; DLQ only Lab, Radiology and Kiorex rx-relay; no controlled replay elsewhere) | Platform + product leads | G-P1-04 | Lost or double-applied events on retry; replay without authorisation | every consumer route dedupes by producer/consumer/tenant/event id durably; scoped, audited replay endpoint per product; failure-injection tests (duplicate, delayed, out-of-order) per flow | L |
| G-P1-06 | P1 | Failure-path coverage: scenarios with no test title found and none executed in this audit | Product QA leads | isolated synthetic stacks | Untested failure paths in the six flows | every failurePaths row in user-flow-registry has a test pointer and a recorded run (commit, timestamp); e2e-coverage-matrix rows carry real results | L |
| G-P1-07 | P1 | Kiorex route acknowledges 14 Clinic identity events without behaviour; matching not adopted by Pharmacy, Lab and Radiology as emitters | Patient-identity programme | PDPL counsel | Cross-product registration journeys incomplete; duplicates across products | adoption plan per product with merge/unmerge review; flow F1 as-built converges to intended | L |
| G-P1-08 | P1 | Radiology and Dental are not deployed and PACS is fixture-only | Radiology lead | vendor PACS, hardware proof | Flow F5 only simulated; no tenant PACS | PACS and modality evidence recorded before any enablement; events needed by Kiorex registered additively | L |
| G-P2-01 | P2 | No named engineering owner per engine | Founder | none | Ownership questions unanswerable; single-owner rule unenforceable by name | engine-registry owner fields filled with a person or team; fitness check requires a non-empty owner for BUILT engines | S |
| G-P2-02 | P2 | Path-signature adoption is a heuristic | Architecture | none | Counts include noise; weak signals can read as adoption | each BUILT cell links an explicit adapter file, then the heuristic is retired; engine capability manifests list entry points | M |
| G-P2-03 | P2 | Local checkouts lag origin/main (platform by 33 commits, Clinic main by 15) | Each repo owner | none | Anyone reading the working tree sees stale code | audits run from remote tips (snapshot.mjs) or a fresh pull; CI fitness uses the same remote-tip mode | S |
| G-XP-01 | P1 | Kiorex imaging port is mock-only: no HTTP hop Kiorex -> Radiology, and /me/imaging/reports reads the mock adapter | close-platform (Kiorex imaging module) | Radiology inbound /v1/inbound/events contract (exists) | Clinic radiology referrals never reach a real centre through Kiorex; the patient app cannot show a real released report | an HTTP ImagingPort adapter behind a flag (default off) relaying RadiologyReferral* to the registered centre with the platform service identity; xp-05 Kiorex -> Radiology hop runs without HARNESS_BRIDGED; xp-05 patient-view FINDING turns into a passing read-through | M |
| G-XP-02 | P1 | Lab correction: the Kiorex wallet keeps the version-1 LAB_STRUCTURED record VERIFIED after a corrected version 2 is released | close-platform (Kiorex wallet), close-lab (event shape) | LabReportCorrected relay (G-P0-01) | The patient sees an outdated value as current | xp-04 'correction reaches Kiorex' passes: v1 not VERIFIED once v2 is released | S |
| G-XP-03 | P2 | Clinic identity and registration events leave the Clinic only with PATIENT_IDENTITY_EVENTS_OUTBOX=on (default off) | Founder decision, close-clinic | ADR-102 consumer set | With the default, Kiorex never hears registration outcomes; the xp harness runs with the switch on and says so | decision recorded: default stays off or on per environment (recorded 3 Dec 2026: on everywhere); harness runs without the override | S |
| G-XP-04 | P2 | RECEPTIONIST cannot manage QR self-registration without a nav-tab grant (not in PATIENT_MUTATE_ROLES) | Founder decision, close-clinic | none | The front desk may be unable to run the registration inbox it is designed for | decision recorded; role matrix test updated either way | S |
| G-XP-05 | P2 | Founder decision: should a DIRECT Clinic lab order (Lab -> Clinic, LAB_CLINIC_EVENTS=on, consent KIORLY_CLINIC_IMPORT) also receive structured result values? | Founder decision, close-lab, close-clinic | ADR-080 amendment if yes (today LabStructuredResultsShared goes only to a consenting Kiorex vault) | On the direct path the ordering doctor gets the signed report link and version (correction and supersede proven) but no trended values; on the relay path values arrive | decision recorded; if yes: ADR-080 amended, Lab fan-out of LabStructuredResultsShared under KIORLY_CLINIC_IMPORT, xp-04b asserts the corrected value at the Clinic | M |
| G-XP-06 | P1 | An HTTP-linked imaging centre could not be listed at Kiorex: the partner contract carried no licence evidence and no ops route recorded it | close-platform, close-rad-dental | none | No real centre listable through the partner API | licence evidence reaches Kiorex from the centre or an audited ops route; xp-05 without a licence fixture | S |

### Cross-product inbound routes: signature verification

Every route one product exposes to another is listed in `inbound-route-registry.json`: the prefixes in `curated/inbound-manifest.mjs` with no user session, plus any route that reads a signature header. `scan-inbound.mjs` parses the TypeScript and follows the call path (guard `canActivate`, handler, the services it calls through constructor types, functions injected at the composition root) to a crypto-level check: HMAC `timingSafeEqual`, JWS/JWT verification, or a verifier exported by a `@kiorex` package. It proves that a check is reachable from the route, not that every branch takes it.

| Product | Cross-product routes | Signature verified | GET handshakes (no payload) | Without verification |
|---|---|---|---|---|
| kiorly-clinic | 79 | 77 | 1 | 1 |
| kiorex-platform | 29 | 28 | 0 | 1 |
| kiorly-pharmacy | 7 | 6 | 1 | 0 |
| kiorly-lab | 25 | 24 | 1 | 0 |
| kiorly-radiology | 12 | 12 | 0 | 0 |
| kiorly-dental | 1 | 1 | 0 | 0 |

Check rule R11 fails when a cross-product route has no verification on its call path, unless the route is in the `inboundWithoutSignature` ratchet with an ADR (empty today).

### Keeping it honest: the fitness check

`node platform/traceability/check.mjs` (also run by `cd platform && npm test` as `test/traceability.test.ts`, with mutation tests) fails when an engine is missing from the inventory or a registry, a registered event is missing from a registry or has no owner engine, an emitted-but-unregistered name has no documented class, a wire-live event has no Kiorex handler, a registered event has no emission site, or a package or module cycle appears. The last two use a ratchet (`fitness-baseline.json`, linked to gaps G-P0-03 and G-P1-02): existing findings are recorded, new ones fail, and an entry must be removed when it is fixed. It is additive and flag-free.

Regenerate after a repo moves: `node platform/traceability/snapshot.mjs <dir>` then `TRACE_SNAPSHOT=<dir> node platform/traceability/{scan-events,scan-routes,scan-adoption,scan-packages,scan-tests,build}.mjs` and `node platform/traceability/render-handbook.mjs`. Raw scan output stays in the git-ignored `platform/traceability/evidence/`.

<!-- TRACE:END -->
