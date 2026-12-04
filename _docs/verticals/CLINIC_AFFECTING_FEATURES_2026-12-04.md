# Clinic-affecting features from the world-class gap audit (4 Dec 2026): founder decides

Source: [WORLD_CLASS_GAP_AUDIT_2026-12-04.md](WORLD_CLASS_GAP_AUDIT_2026-12-04.md), section 6; machine form in [gap-table.json](gap-table.json) (`clinicAffecting: true`).

Each feature below ships **ON** for Dental, Radiology and Pharmacy, and for NURSE-edition or `pack_physio` organisations where it applies. For **general clinics** (and Dr Ahmed's live organisation) it stays **OFF** until the founder decides. Reply per row: ON for general clinics / keep OFF / not wanted.

- **S03** Digital intake: medical-history, consent and questionnaire forms filled at home or on a clinic tablet, signed, versioned. Default proposed: OFF (founder list).
- **S06** Insurance: payer and plan registry, contracted price lists, eligibility check, pre-authorisation, claim lifecycle, remittance and denial tracking. Default proposed: OFF (founder list).
- **S08** Patient feedback: post-visit survey, NPS, complaint ticket with follow-up. Default proposed: OFF (founder list).
- **S12** Staff licence and credential tracking with expiry alerts; credential claim used for signing rights. Default proposed: OFF (founder list).
- **S18** Uniform accountant export and configurable VAT lines, tax numbers on documents (no tax-authority filing). Default proposed: OFF (founder list).
- **S19** Data-protection operations: patient data export, retention schedules per market, legal hold, deletion requests (Egypt PDPL first). Default proposed: OFF (founder list).
- **S20** Accessibility and theme parity: screen-reader pass, light default, grey dark, phone layout across all staff UIs. Default proposed: OFF (founder list).
- **N09** Visit plans: pause and extend (today only end and stop-renewal). Default proposed: OFF (`clinic.session_plans` stays OFF for general clinics).
- **T05** Group classes with capacity (Pilates, hydrotherapy, post-op groups). Default proposed: OFF (founder list: touches the shared appointment model).

Also noted: N05 incident register (Nurse only; joins this list if exposed to general clinics); S04 pay-by-link is OFF everywhere (live payments).

## Decision (4 Dec 2026)

Founder, relayed by the programme coordinator: "For the clinic gaps apply them as well for the new features". Contracts 1.62.0 (`kiorex-contracts` f6e9adf) turns the general-clinic side ON with no gate: `clinic.digital_forms` (S03), `clinic.insurance_claims` (S06, new), `clinic.feedback` (S08), `clinic.credential_alerts` (S12), `clinic.data_requests` (S19), and `clinic.group_sessions` (T05) for every clinic. S18 and S20 carry no flag. N09 stays under `clinic.session_plans` (separate clinical gate GKN1). Still OFF everywhere: dictation and clinical AI, live payments, controlled drugs, eRx legal validity.
