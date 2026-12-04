# ADR-095: Kiorly Dental engine placement, and KVF 1.2.0

**Status: Proposed (30 Nov 2026); clause 2 (Phase 0 hosting) and the extraction criteria superseded by ADR-107 (4 Dec 2026: Dental in its own repository, kiorly-dental).** Engineering decision from the dental golden-path run. Founder signature pending. Builds on ADR-005, ADR-025, ADR-070 to ADR-074.

## Context

The founder's dental brief asks for Kiorly Dental Management (Kiorly DM) as the fifth Phase 0 vertical: one Kiorly Dental Engine (KDE) on the three-layer model (ADR-074), and a decision on whether Dental gets its own repository like `kiorly-radiology` or lives inside it.

Facts that decide it:

- A dental practice is a clinic. Kiorly Clinic is the system of record for appointments (ADR-005), patients, invoices and Kiorly Pay. Clinic already has a dentist profession (`User.profession = DENTIST`), a `DENTISTRY` specialty, a `pack_dental` entitlement and a flat per-tooth chart (`DentalChartTooth`, CL-07, no surfaces and no versions).
- Radiology needed its own product because a standalone imaging centre is a different tenant type with its own data, such as studies and equipment (ADR-071). A dental centre is not: its patients, bookings and billing are clinic data.
- KVF (`@kiorly/vertical-framework`) lives in `kiorly-radiology/packages/vertical-framework`. It is not yet published as a tarball (R-P1-9, FD-R09), so a vertical in another repository cannot consume it without copying it.
- The architecture fitness functions in `kiorly-radiology/test/architecture.test.ts` already enforce the layer rules for every `packages/*-domain`.

## Decision

1. **KDE is a domain engine, not a new product database.** The pure engine is `kiorly-radiology/packages/dental-domain`: odontogram, perio, plans, specialty records, dental lab work orders, sterilization, chairs and equipment, imaging requests, listing de-duplication, localization and configuration. It imports only itself, node builtins and KVF; this is enforced by the existing fitness functions.
2. **Phase 0 hosting.** For Phase 0 the engine and its API slice (`apps/dental-api`) live in the `kiorly-radiology` workspace repository, next to KVF. No new GitHub repository is created. The repository name is historical; its README says it hosts KVF, Radiology and Dental.
3. **Clinic stays the system of record** for dental appointments, patients, invoices and payments. KDE references Clinic ids. A standalone dental centre is a Clinic tenant with KDE enabled (`INDEPENDENT_ORGANIZATION`). A dental department inside a multi-specialty clinic or hospital is `INTEGRATED_DEPARTMENT`, sharing the host's patient registry and billing. Kiorex connectivity is the second, independent dimension, giving four modes, all checked by `runConformance`.
4. **Imaging is not re-implemented.** Dental imaging uses the Radiology engine's referral contracts, `PacsAdapter` and the outbound-only edge gateway through an `ImagingPort`.
5. **Dental lab work orders are not lab orders.** They use the new KVF external-work-order lifecycle and never produce `LabOrderIssued`. Only biopsies go to Kiorly Lab, through the existing electronic lab order (`PathologyOrderPort`).
6. **Flags** use the `dental.` namespace (`dental.enabled`, `dental.marketplace`, `dental.imaging`, `dental.lab_work_orders`, `dental.staff_app`, `dental.ai`). All default off and are launch-locked. They are added to the `kiorex-contracts` flag catalogue additively. Clinic keeps `pack_dental` and maps it to `dental.access` at its adapter, so no live key is renamed.
7. **Sterilization, disinfection, consent, guardian and pregnancy-screening rules are safety controls** (ADR-025). They are never flags.
8. **KVF 1.2.0 (additive).** It adds only what a second vertical genuinely needed and would otherwise copy:
   - `state-machine.ts` and `errors.ts`, lifted from the Radiology pattern. Radiology keeps its own copy until a separately approved refactor.
   - `charting.ts`: versioned, sealed, site-keyed snapshots and their comparison.
   - `plans.ts`: phased, multi-session items with dependencies.
   - `work-orders.ts`: the external vendor work-order lifecycle.
   - The capabilities `specialty-charting`, `multi-session-plans`, `external-work-orders` and `diagnostic-imaging`.
   - Scaffold fixes: the AI flag is emitted when `ai-integration` is requested, and the workspace dependency range is `*`.

## Extraction criteria (when Dental moves to its own repository `kiorly-dental`)

Move it when any one of these is evidenced:

- KVF is published as a versioned tarball (R-P1-9).
- Dental needs a release cadence independent of Radiology.
- A separate team owns it.
- Dental needs data that cannot live in the Clinic tenant model, for example a dental-lab tenant type.

The packages are self-contained, so the move is a directory copy plus a dependency change.

## Alternatives

- **Inside `clinics-management`.** Rejected for the engine. Clinic is the busiest repository: `schema.prisma`, `openapi.json` and `app.module.ts` are edited by several sessions at once. A pure engine there would not get the three-layer fitness functions. Clinic still gets the integration adapter.
- **A new `kiorly-dental` repository now.** Rejected for Phase 0. It would need a GitHub repository created by the founder and a copied KVF.
- **Extending CL-07 `DentalChartTooth`.** Rejected. It has no surfaces, versions, signatures or comparison, and changing it would rewrite live data. Legacy rows import read-only (`fromLegacyClinicStatus`) and never guess a finding.

## Consequences

- The repository now hosts two verticals. `test/registry.test.ts` registers both together and checks that their event names do not collide.
- Radiology's private state machine and KVF's are duplicates until the Radiology adoption refactor. This is recorded as a follow-up, not done here.
- Clinic, Kiorex and staff-app integration go through adapters and flags that default off. Nothing is live until founder gate evidence exists (ADR-024).
