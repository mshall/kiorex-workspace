# Contracts version for the vertical world-class programme

**Every wave pins `@kiorex/contracts` 1.56.0 or later** (`kiorex-contracts` commit `33ae82e`, 4 Dec 2026, wave 0). Consumers install the vendored tarball, as for earlier versions.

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
