# Kiorly Dental: product guide (1 Dec 2026)

Status: **BETA in the manifest, not GA.** The software is complete for the work listed below and tested locally; it is not deployed, and the clinical safety review (gate GDN1), counsel review of consent wording, real adapters and production sign-in are human or vendor actions listed in `DENTAL_COMPLETION_REPORT.md`. Diagrams: `DENTAL_DIAGRAMS.md`. Operations: `kiorly-radiology/apps/dental-api/Docs/RUNBOOKS.md`.

## What it is

A dental practice system for an independent clinic or a department of a Kiorly Clinic: patients and medical alerts, the odontogram (FDI, Universal and Palmer; permanent, primary and mixed dentition; surfaces M D B L P O I), six-site periodontal charting, treatment planning in phases with estimates from the clinic's own fee schedule, appointments and chair scheduling with turnover, clinical notes, consent forms with signatures, prescription records, photos and radiograph files, invoices and payments, manual insurance claims, recalls and reminders, dental lab work orders, sterilization and instrument-pack traceability, reports and CSV for the accountant. Arabic and English with right-to-left, light and dark, desktop and phone.

Where it lives: engine `kiorly-radiology/packages/dental-domain` (pure TypeScript, three-layer model, ADR-095), API `kiorly-radiology/apps/dental-api`, web workspace `kiorly-radiology/apps/dental-web`, staff app module in `kiorly` (Dental product), patient views in `kiorex-platform` (`apps/api/src/dental-care`, `apps/mobile`). Kiorly Clinic stays the system of record for appointments when Dental runs as a department; Dental never imports another product's source.

## Screens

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

## Roles and permissions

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

## Flags: what each one needs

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

## Things the clinic must configure before the first patient

The Readiness tab in Settings shows each step with its owner: dental add-on (Kiorly), the master flag with its gate (Kiorly with the founder's reference), at least one chair, a fee schedule (an unpriced procedure cannot be invoiced), consent forms approved by the clinic's counsel (starter forms are drafts and cannot be signed), the infection-control policy approved by the officer (without it no sterilizer cycle is released), an autoclave, and the guardian-consent age (default 21, the cautious choice, counsel decides).

## Language, accessibility, states

English and Arabic with right-to-left layout, Arabic names for all 52 teeth, surfaces, conditions and procedures; Western digits by default (as in the staff app), Arabic-Indic digits optional in Settings; light and dark themes; the browser suite runs axe-core (WCAG 2.1 A and AA plus best practice) on 22 screens in English and Arabic, light and dark, desktop and a 375 px phone with zero violations and the strict content security policy intact. Every list has loading, empty and error states; every write shows the server's reason; staff-app clinical writes are refused while offline and never queued.

## Tests

See `DENTAL_COMPLETION_REPORT.md` for the numbers of the last run.
