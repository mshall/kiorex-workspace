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
