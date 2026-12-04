# Contracts version for the vertical world-class programme

**Wave 2 sessions pin `@kiorex/contracts` 1.57.0** (`kiorex-contracts` commit `fbc3b47`, 4 Dec 2026, coordinator decision; wave 1 pinned 1.56.0, commit `33ae82e`). Consumers install the vendored tarball, as for earlier versions (`npm run pack:local` in kiorex-contracts, copy `dist-pack/kiorex-contracts-1.57.0.tgz` into the product's `vendor/`).

## 1.57.0 (wave 2, additive to 1.56.0; owner of contracts in wave 2: wc-patient)

The patient-side reads of `openapi/kiorly-verticals.v1.openapi.json` (fragment 0.2.0). Each product implements them on `/vertical/v1`, HMAC-signed like the marketplace API, behind its own flag, with organisation-local patient keys only:

| Route | Row | Flag the product checks | Implemented by |
|---|---|---|---|
| `GET /providers?product=` | S01 | `<vertical>.online_booking` | wc-dental, wc-radiology, wc-clinic-nurse-physio |
| `GET /services`, `GET /slots?serviceRef&from&to` | S01 | `<vertical>.online_booking` | same |
| `GET /patients/{patientRef}/forms-due` | S03, T02 | `<vertical>.digital_forms` (Physio: `clinic.physio_digital_forms`) | same |
| `GET /patients/{patientRef}/plans` | S16 | `kiorex.patient_plan_acceptance` at Kiorex; the product's own plan rules | wc-dental, wc-clinic-nurse-physio |
| `GET /patients/{patientRef}/programmes`, `POST /programmes/{programmeRef}/adherence` | T03 | `clinic.physio_hep_app` | wc-clinic-nurse-physio |
| `GET /patients/{patientRef}/family-view?grantRef=` | N04 | `nurse.family_portal`; the product checks the Kiorex family grant (owner, member, VIEW, unexpired) and answers only the FamilyView fields | wc-clinic-nurse-physio |

`X-Kiorly-Org-Ref` names the organisation (required on the new organisation routes, optional on the 1.56.0 routes). Kiorex (wc-patient) calls all of them through `apps/api/src/verticals` and keeps its mock products (`VERTICALS_MODE=mock`) as the default until the products serve them.

## 1.56.0 (wave 0)

What 1.56.0 adds (all additive; details in `kiorex-contracts/CHANGELOG.md` and `docs/FLAGS.md`):

| Area | Added |
|---|---|
| Flags | 95 flags, one per gap row and vertical in `gap-table.json`: 84 ON, 11 launch-locked OFF, 37 organisation-scoped |
| Flag scope | `orgScope {editions, packs}` on a catalogue entry; evaluate with `EvalContext.edition` and `EvalContext.packs`; reason `out_of_org_scope`. Nurse flags apply only to NURSE-edition organisations and physiotherapy flags only to `pack_physio` organisations, so general clinics (and Dr Ahmed's live organisation) see them OFF |
| Events | `VerticalBookingHeld`, `VerticalBookingHoldResolved`, `FormSubmitted`, `InsuranceClaimStateChanged`, `SerialDispensed`, `AssessmentScored` (cross-product, v2-draft; ids, states, organisation-local patient keys and hashes only) |
| Shared types | `types/insurance-eligibility`, `insurance-preauthorisation`, `insurance-claim` (MANUAL, MOCK or REAL payer mode; REAL only after sandbox evidence), `form-template` (provider-authored wording only), `form-submission`, `credential`, `gs1-serial` |
| API fragment | `openapi/kiorly-verticals.v1.openapi.json` (draft): booking holds, form templates and submissions, plan acceptance, eligibility and claim status |

Flag defaults (founder, 4 Dec 2026):
- **ON:** Dental, Radiology and Pharmacy features; Nurse and Physio features within their edition or pack.
- **OFF, launch-locked:**
  - the four dictation flags (clinical AI);
  - `radiology.edge_gateway` (E-3) and `radiology.teleradiology` (FD-R07);
  - `pharmacy.storefront` (NH-PH-004);
  - the general-clinic side of the clinic-affecting rows (`clinic.digital_forms`, `clinic.feedback`, `clinic.credential_alerts`, `clinic.data_requests`, gate `FC-WC`, founder list).

Other notes:
- **Kept as they were:** live payments (`*.kiorly_pay`), controlled drugs, eRx legal validity (`dental.erx_handoff`), `clinic.session_plans` and existing launch gates.
- **Safety controls are never flags (ADR-025).** Patient recall reminders are `*.followup_reminders`, because the token `recall` belongs to the drug-recall quarantine safety control.

No tax-authority content anywhere (ADR-011).
