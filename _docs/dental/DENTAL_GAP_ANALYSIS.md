# Kiorly Dental: gap analysis (discovery, 30 Nov 2026)

Scope: the founder's master Dental brief (fifth Phase 0 vertical). Sources read: `AGENTS.md`, `CLAUDE.md`, `_docs/LLM_HANDOFF.md`, ADR-070 to ADR-074, `_docs/architecture/*`, `_docs/radiology/HOW_TO_ADD_A_VERTICAL.md`, the KVF 1.1.0 source (`kiorly-radiology` at `18cccc3`), Clinic on branch `kiorex`, the `kiorex-contracts` 1.19.0 flag catalogue, and both test websites in the built-in browser.

Process note: the findings below were collected before any code was written. This file was typed up while the domain core was being built, so it is not a pre-dated document.

## 1. What already exists

| Area | Where | What it does | Gap against the brief |
|---|---|---|---|
| Dentist profession | Clinic `User.profession = DENTIST` (PRSOP01), specialty `DENTISTRY`, verification rules (Dentists Syndicate and MoH licence) | Scope of practice; the DENTISTRY profession gets the `dental_chart` template | None for identity. Reuse as is. |
| Dental chart | Clinic CL-07 `DentalChartTooth` (`schema.prisma`), `GET/PUT /clinical/patients/:id/dental-chart`, `pack_dental` entitlement (off on all plans) | One status string per FDI tooth (11 to 48, 51 to 85), a plan note and a fee | No surfaces, no versions, no signature, no comparison, no Universal or Palmer, no mixed-dentition rules, and the fee sits on the chart (it mixes clinical and money). Kept read-only; the new engine imports it without guessing. |
| Dental form template | Clinic `clinical-default-form-templates.ts` (dental examination and treatment-plan sections) | Free-form SOAP-style template | Not structured; stays for clinics that do not enable KDE. |
| Specialty template flag | `clinic.specialty_templates.<code>` (launch-locked, gate NH010/GPR2) | Per-specialty template switch | Template-level only; it does not switch an engine. `dental.*` keys are new. |
| Dental imaging department type | Radiology manifest `departmentTypes: [..., "dental-imaging"]` | Radiology knows dental imaging as a department | Reused: dental imaging goes through the Radiology engine. |
| Appointments, patients, invoices, Pay | Clinic (ADR-005), Kiorly Pay | System of record | Reused through ports; KDE owns no appointment. |
| eRx, lab orders, referrals | Clinic eRx (`PrescriptionIssued`), electronic lab orders (`LabOrderIssued`, contracts 1.17.0), referrals | Existing contracts | Reused through ports. Dental lab work is a different thing (see section 3). |
| Inventory, equipment | Lab and Pharmacy inventory engines (lots, FEFO), Lab analyzer and quality pattern | Product-specific | No dental materials or implant-lot traceability; port defined (EXISTS_EXTEND). |
| Kiorex marketplace | Dentists listed as Clinic doctors with specialty DENTISTRY | Search by specialty | No dental category. Risk: a naive category would list a dentist twice. |
| Flags catalogue | `kiorex-contracts/flags/catalogue.json` (104 keys) | Control plane | No `dental.*` keys and no Radiology keys. |
| KVF | `kiorly-radiology/packages/vertical-framework` 1.1.0 | Manifest, validation, registry, four-mode resolver, scaffold, conformance | No charting, multi-session plan or external work-order primitives. Scaffold bug found: see the metrics file. |
| Websites | test.kiorly.com (static Kiorly site), test.kiorex.com (Kiorex patient web) | Products: Clinic, Pharmacy, Lab, Nurse, staff app, hospitals | Neither mentions dental. |
| Staff app | `kiorly` (Expo), modules Clinic, Nurse, Pharmacy, Lab | Module pattern | No Dental module. |

## 2. Missing entirely (built in this run)

- Surface-level odontogram with FDI, Universal and Palmer numbering; permanent, primary and mixed dentition; surfaces M, D, B, L, P, O, I; versioned, sealed exam snapshots; comparison.
- Six-site periodontal chart (PD, recession, CAL, BOP, plaque, suppuration, mobility, furcation) with summary and change detection. It does not stage or grade; the dentist decides.
- A treatment-planning engine with clinical, payment and insurance status as three separate machines; consent and guardian rules; dependencies; multi-session items; estimates from the organisation's own prices only.
- Specialty workflows and records for general, ortho, endo, perio, implant, prostho, pediatric and oral surgery.
- Dental lab work orders (prosthetic work, not pathology specimens).
- Sterilization cycles, instrument packs, patient traceability and biological-indicator recall.
- Chairs and equipment with turnover and radiation-licence recording.
- Kiorex dental listing de-duplication, Egypt localization and layered super-admin configuration.

## 3. Design decisions forced by the gaps

1. **Dental lab work order is not a lab order.** Kiorly Lab orders are diagnostic specimens with results. A crown is a manufactured item with a vendor, due date, try-in and remake. Mixing them would send crowns into an LIS. Hence the KVF external-work-order lifecycle; biopsies alone use the existing lab order.
2. **The chart records state; the plan records intent.** CL-07 put a fee on the chart. KDE keeps money out of clinical records.
3. **Engine placement:** see ADR-095 (inside the `kiorly-radiology` workspace for Phase 0; Clinic stays the system of record).
4. **Safety controls are not flags:** sterilization release, disinfection before sending, consent, guardian and pregnancy screening.

## 4. Out of scope or blocked (recorded honestly)

| Item | Status | Why |
|---|---|---|
| Real intraoral sensor, OPG or CBCT device | NOT_VALIDATED | No hardware; the Radiology simulator only. |
| Real dental-lab portal | SIMULATED | No vendor integration chosen. |
| Insurance engine | Port only | It is not built anywhere (Phase 1). |
| Diagnostic dental AI | Not built, `dental.ai` off | Clinical AI stays disabled. |
| Prices, add-on price for dental | NEEDS_HUMAN | The founder sets prices. |
| Minor age for consent; perio and imaging thresholds; sterilization policy | NEEDS_HUMAN | Counsel, dental lead and the organisation's infection-control officer. |
| Gates GDN1 (clinical safety review) and GDN2 (marketplace) | NEEDS_HUMAN | Never recorded by code (ADR-024). |
