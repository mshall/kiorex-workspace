# Patient experience depth report (V5, Part 19)

Prepared 12 Dec 2026 by the V5 experience workstream. Source: a read-only survey of the patient web app and API modules in `mshall/kiorly-marketplace` at `6a4723d9` (main after PR 82). This is a first-pass reconciliation by file inspection, not a behaviour test. Classifications use the Part 6 vocabulary. Nothing here is a claim that a feature works for real patients.

## 1. What the survey found

- Patient web pages exist for appointments, records, record detail, results, lab, imaging, pharmacy orders, dental care, care plans, my care, notifications, preferences, insurance profile, payments, reviews, surgical case and medical-travel portals, and a Passport page.
- `apps/web/src/features/health-workspace/HealthWorkspacePage.tsx` is a Health Twin workspace with overview, body, timeline, care and privacy tabs. It is behind a flag (off unless enabled), shows one person at a time, and keys tabs per person so family members are never mixed.
- API modules relevant to Part 19: `records`, `patient`, `care-hub`, `engagement`, `waitlist`, `empi`, `passport`, `relationships`, `telemedicine`, `homecare`, `insurance`, `patient-pay`, `reliability`.
- No wearable integration was found anywhere in web, mobile or API sources (no HealthKit or Health Connect reference).

## 2. Requirement status

| Req (Part 19) | Status | Basis | Gap and next step |
|---|---|---|---|
| 188 Personal Health Timeline | PARTIAL, flag-gated | Health workspace timeline tab; records and results pages | Needs provenance labels per entry and a statement of which sources are absent; needs flag decision (founder-level, not changed here) |
| 189 Family Care Dashboard | IMPLEMENTED_UNVERIFIED | `relationships` module, per-person keying in the workspace, delegation strings in the identity feature | No browser journey proves explicit profile selection and that a family relation alone grants nothing. Needs the journey test |
| 190 Medication management | PARTIAL | Prescription and pharmacy order pages; vault snapshot references medication | Patient reminders and caregiver assistance not confirmed. Do not change treatment: reminders must come from clinician instructions |
| 191 Chronic Care Journeys | MISSING as a patient feature | Only safety and policy files mention chronic conditions | Needs clinician-approved plan model from the Clinic specialty packs. Depends on the clinic workstream |
| 192 Preventive reminders | MISSING | No source | Requires reviewed guidance content; keep OFF until reviewed |
| 193 Health Document Intelligence | MISSING | No patient-side OCR extraction found | Extraction must stay a draft until the patient confirms and a clinician reviews |
| 194 Patient expense intelligence | PARTIAL | `patient-pay`, payments page, account payments page | Needs separate totals for estimates, pending and collected cash; family roll-up only where authorized |
| 195 Connected Care Navigator | PARTIAL | `care-hub` module and care hub page | Verify it surfaces only authorized next steps and never creates orders |
| 196 Second opinion coordination | PARTIAL | Second-opinion references in the surgical-care controller | Not a general patient flow yet |
| 197 Wearables | MISSING (P2) | No source | P2; stays unbuilt until permission, provenance and revocation design exists |
| 198 Surgical recovery experience | PARTIAL | Surgical case page, homecare module | Needs urgent-care guidance for serious symptoms and human escalation proven in a test |

## 3. What this workstream will and will not change

- Will: record the status above, add journey-test requirements to the qualification list, keep landing claims labelled.
- Will not: enable any flag, add a clinical recommendation, or build a feature that belongs to another V5 workstream. Chronic care and preventive rules wait for clinician-reviewed content from the clinic workstream.
- Open: a behaviour check of each PARTIAL row needs a signed-in journey run on the test site. That is not done in this document.
