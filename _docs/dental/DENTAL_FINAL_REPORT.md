# Kiorly Dental Management (Kiorly DM): Phase 0 final report (30 Nov 2026)

Kiorly DM is the fifth Phase 0 vertical, built as one Kiorly Dental Engine (KDE) on the three-layer model.

**Update 1 Dec 2026:** the follow-ups below were built; see `DENTAL_COMPLETION_REPORT.md`, `DENTAL_PRODUCT_GUIDE.md` and `DENTAL_DIAGRAMS.md`. This report stays as the record of Phase 0.

Related documents: [Gap analysis](DENTAL_GAP_ANALYSIS.md), [Golden-path metrics](DENTAL_GOLDEN_PATH_METRICS.md), and ADR-095 (placement and KVF 1.2.0).

## Status legend

Every row below carries exactly one status.

| Status | Meaning |
|---|---|
| **TESTED** | Built, with automated tests passing locally. |
| **SIMULATED** | Works against a fake or mock (port, provider or device). |
| **FLAGGED** | Built, but behind a `dental.*` flag that defaults off and is launch-locked. |
| **PLANNED** | Not built; described. |
| **BLOCKED** | Needs a human or an outside action. The blocker is named. |

Nothing is deployed. Nothing claims clinical, device or regulatory validation. Clinical AI is disabled.

## Commits

| Repository | Branch | Commit | What |
|---|---|---|---|
| kiorly-radiology | main | `7010894` | KDE domain core (`packages/dental-domain`), KVF 1.2.0, workspace dependency fix |
| kiorly-radiology | main | `d2143f1` | `apps/dental-api` Postgres slice and README |
| kiorex-contracts | main | `564d0b8` | 1.20.0: six `dental.*` flags, gates GDN1 and GDN2. The `v1.20.0` tag is local only, as with 1.19.0. |
| clinics-management | kiorex | `6feae872` | KDE bridge (`apps/api/src/dental/kde-bridge.ts`) and `dental.*` flag keys, all off |
| clinics-management | main | `4952e0fa` | The same change (`[skip ci]`, 7 files, no infra) |
| kiorex-platform | main | `a9cdf67` | Kiorex Dental category behind `dental.marketplace`, as a view over existing dentistry listings |
| kiorex-account | main | `bc24575` | test.kiorly.com source: Kiorly Dental product card (EN and AR, "Coming soon (pilot)", no price) |
| kiorly (staff app) | main | `0a05f50` | Dental module behind `dental.staff_app` |
| kiorex-v2 | main | this docs commit | ADR-095 and `_docs/dental/*`. The workspace registry entry was added by the architecture session in `cb78944`. |

## Test evidence (run locally, 30 Nov 2026)

| Suite | Tests | Result |
|---|---|---|
| kiorly-radiology whole repo (`npm run typecheck && npm test`) | 181 | Pass. This is KVF 21, radiology domain 29, dental domain 31, edge gateway 7, FHIR 6, adapters 4, architecture 9, radiology API 41, dental API 33. |
| Dental API e2e (http 9, modes 7, security 10, resilience 7) | 33 | Pass. The resilience file was run three times and was stable. No test databases were left behind. |
| kiorex-contracts (`vitest`) | 498 | Pass |
| Clinic bridge plus feature-flag node tests | 178 | Pass; `tsc` clean |
| kiorex-platform dental unit (4) and integration (2) | 6 | Pass. The wider integration run (107) passes. The full API unit run has 1 failure, `url-policy.unit.spec` (robots rule for an SPA route in `App.tsx`). The dental commit does not touch the files that test checks; I did not confirm whether the failure predates it. |
| kiorly-site | 63 | Pass |
| Staff app (`jest`, 26 of them dental) | 543 | Pass; `tsc` clean. Not run in Expo web or a simulator. |
| Workspace registry (`platform`, `npm test`) | 19 | Pass, including the dental manifest, flag drift and fitness rules |

## Traceability matrix (brief scope to evidence)

| # | Brief requirement | Implementation | Evidence | Status |
|---|---|---|---|---|
| 1 | Dedicated KDE on the three-layer model | `packages/dental-domain`; imports only KVF and node builtins | `test/architecture.test.ts` (fitness), `test/registry.test.ts` | TESTED |
| 2 | Odontogram numbering: FDI, Universal, Palmer | `numbering.ts` | Round-trip for all 52 teeth and anchor values (domain tests) | TESTED |
| 3 | Dentition: permanent, primary, mixed | `numbering.ts`, `odontogram.ts` (successor rule, dentition change) | Mixed-dentition test | TESTED |
| 4 | Surfaces M, D, B, L, P, O, I | `validSurfaces`, finding validation | Odontogram rules test (12 invalid cases) | TESTED |
| 5 | Versioned exam snapshots and comparison | KVF `charting.ts` (sealed, immutable after signature, amendment with reason) and `compareExams` | Snapshot and comparison tests; API exam compare e2e | TESTED |
| 6 | Interactive odontogram UI | Staff app read-only viewer with numbering toggle | Staff app tests | TESTED (read-only). Interactive charting web UI: PLANNED |
| 7 | Six-site periodontal charting | `perio.ts`: PD, recession, CAL, BOP, plaque, mobility, furcation, summary and change; no staging | Perio test; API e2e | TESTED |
| 8 | Treatment planning, clinical status separate from payment and insurance | `treatment-plan.ts`: three machines; consent, guardian, dependencies, imaging and tooth gates; estimates from the organisation's prices only | "never by payment or insurance" test; API e2e where insurance is DENIED and the work still completes | TESTED |
| 9 | Specialty workflows (8) | `specialties.ts`, `procedures.ts`, `specialty-records.ts` (endo canals, implant lot and stages, ortho case and aligners, pediatric Frankl, surgery ASA, anaesthesia lots) | Specialty tests | TESTED (domain). API endpoints for specialty records: PLANNED |
| 10 | Dental imaging reuses Radiology, PACS and edge gateway | `imaging.ts` (DICOM mapping, justification, pregnancy decision, device and licence check), `ImagingPort` | Imaging test; API e2e with a fake port, including port down | SIMULATED, FLAGGED (`dental.imaging`) |
| 11 | Dental lab work orders, not pathology specimens | `lab-work-orders.ts` on the KVF external-work-order lifecycle; disinfection before sending; remake loop; overdue | Work-order test; API e2e | TESTED, FLAGGED (`dental.lab_work_orders`) |
| 12 | eRx, Lab and Clinic referral through existing contracts | `PrescriptionPort`, `PathologyOrderPort` (biopsies only), `ReferralPort`, all mapped to the existing contracts | Ports table test | PLANNED (ports defined, adapters not wired) |
| 13 | Kiorly Pay reuse | `PayPort` (`@kiorex/pay-contract`); payment machine per item | Payment machine tests | SIMULATED (no charge call wired) |
| 14 | Inventory | `InventoryPort` (EXTEND); implant and anaesthesia lot capture | Lot recall test | PLANNED (port only) |
| 15 | Chairs and equipment | `resources.ts` (turnover, status, service due, radiation licence recorded); DB exclusion constraint | Chair tests; API concurrency e2e | TESTED |
| 16 | Sterilization records | `sterilization.ts` (policy-driven release, no default policy, pack traceability, BI recall); API blocks recalled packs | Sterilization tests; API e2e | TESTED (safety control, never a flag) |
| 17 | Staff app module | `kiorly` Dental module (chairs, odontogram viewer, pack check with no override) | 26 tests | FLAGGED (`dental.staff_app`). Its backend `/dental/*` endpoints in Clinic and the bootstrap `flags`/`entitlements` fields: PLANNED |
| 18 | Kiorex dental category, no duplicate dentist listings | `marketplace.ts` (`planDentalListings`); Kiorex category is a view over existing DENTISTRY listings | Domain de-duplication test; platform integration test (a dentist appears exactly once) | TESTED, FLAGGED (`dental.marketplace`) |
| 19 | test.kiorly.com and test.kiorex.com updated | Kiorly site card committed; Kiorex shows nothing while the flag is off | Local preview of the Kiorly site in EN and AR | BLOCKED. Both repos deploy only by manual `workflow_dispatch` ("Deploy (OpenTofu - staging)") with AWS credentials. The founder runs it. Live hosts were not verified. |
| 20 | Super-admin configuration | `config.ts` (layered global, market, org; validation; restrictive defaults; no prices); API config history and rollback | Config tests; API e2e | TESTED. The values themselves are NEEDS_HUMAN (see below). |
| 21 | Egypt localization | `localization.ts` (Arabic names for all 52 teeth, surfaces, conditions and specialties; Arabic-Indic digits; EGP; FDI default) | Localization test; staff app AR tests; site AR preview | TESTED |
| 22 | Four operating modes | `runConformance` (67 checks); API modes e2e (7); workspace hospital mixed-connectivity test | Conformance and modes tests | TESTED |
| 23 | Security tests | API security e2e: 401, 403, cross-tenant 404, RLS without context, flags off, entitlement, signed-immutable, unknown flag, SQL-injection strings, no PHI in the outbox | 10 tests | TESTED |
| 24 | Resilience tests | Idempotent replay, version conflict, imaging port down, database connection drop, double booking under concurrency | 7 tests | TESTED |
| 25 | Regression | Whole kiorly-radiology repo (Radiology unchanged and green), contracts, Clinic flags, platform, site, staff app suites | See test evidence | TESTED, except the one platform failure noted above |
| 26 | Flags in the `dental.` namespace, additive in the contracts catalogue, minor bump | contracts 1.20.0 | `test/dental-1.20.test.ts` | TESTED. Clinic and platform still vendor 1.18.0 and use local definitions (PLANNED: vendor the 1.20.0 tarball). |
| 27 | Repo decision ADR | ADR-095 | Doc | Done (Proposed, founder signature pending) |
| 28 | KVF extended only for reusable needs | KVF 1.2.0: charting, multi-session plans, external work orders, state machine, plus the scaffold fix | 4 new KVF tests | TESTED |
| 29 | Honest golden-path metrics | `DENTAL_GOLDEN_PATH_METRICS.md` | Doc | Done |
| 30 | Documentation and Google Drive sync | `_docs/dental/*`, ADR-095, Clinic `Docs/DENTAL_KDE_INTEGRATION.md`, how-to update | See the Drive row below | See below |
| 31 | Clinical AI disabled | `dental.ai` off; the API refuses to enable it (`CLINICAL_AI_LOCKED`) | Manifest and API tests | TESTED |

## NEEDS_HUMAN (never decided by code)

- **Gates:** GDN1 (dental clinical safety review by a credentialed dentist) and GDN2 (marketplace: counsel and dental board). The API accepts any non-empty gate-evidence reference to unlock a launch-locked flag locally. Real gate evidence comes from the Kiorex control plane (ADR-024).
- **Prices:** prices and the add-on price for dental.
- **Clinical and safety thresholds:**
  - minor age for guardian consent (counsel; the default 21 is the restrictive choice);
  - perio flag thresholds and the maximum imaging age (dental lead);
  - the sterilization policy (each organisation's infection-control officer; until it is configured, nothing is released).
- **Staff app role names:** `DENTIST` and `DENTAL_ASSISTANT` must be confirmed against Clinic roles.
- **Website deploys:** running the staging deploy workflows for both test sites.

## Follow-ups (not done here)

1. Vendor contracts 1.20.0 into Clinic and Kiorex Platform and drop their local `dental.*` definitions.
2. Clinic endpoints for the staff app (`/dental/chairs/today`, `/dental/patients/:id/odontogram`, `/dental/sterilization/packs/:id/check`), bootstrap `flags`/`entitlements`, and a Clinic web charting UI.
3. Real adapters: Radiology `ImagingPort`, Kiorly Pay charge, Clinic appointments and AppointmentSeries, eRx, pathology order, inventory; an outbox dispatcher; imaging calls moved to a worker.
4. API endpoints for the specialty records.
5. Radiology adopts the KVF 1.2 state machine (removes the duplicate; separate approval).
6. Extract Dental into `kiorly-dental` when an extraction criterion in ADR-095 is met.

## Google Drive

On 30 Nov 2026 these four documents were uploaded to the Drive folder "Kiorex v2", subfolder "Kiorly Dental (Phase 0, 30 Nov 2026)" (id `16AQVuxz6-SvK59aglINxlYKFZ9F8-GVg`), converted to Google Docs:

- this report
- the gap analysis
- the golden-path metrics
- ADR-095

The markdown in `_docs/dental/` and `_docs/adr/` remains the source of truth. No PDF rebuild of the KX volumes was done: KX-01 and KX-22 need the ADR-095 and repository-map entries at the next rebuild.
