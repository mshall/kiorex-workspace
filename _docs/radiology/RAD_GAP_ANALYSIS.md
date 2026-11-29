# Radiology (Kiorly RM) and Vertical Framework: gap analysis

Date 30 Nov 2026. Spec: the founder's MASTER ENGINEERING PROMPT (32 sections) plus the Radiology Engine addendum (18 domain modules, 14 shared-engine ports). Method: read-only survey of `_docs`, `clinics-management` (kiorex), `kiorex-platform`, `kiorly-lab`, `kiorly-pharmacy`, `kiorex-contracts`, `kiorex-pay-contract`; evidence is a path under `kiorex-v2/`. Not inspected in depth (rows say so): Clinic booking internals, subscription kernel internals, Kiorex AI gateway internals, staff app, infra modules. Google Drive was not touched (see RAD_CONTINUATION, blocker B-1).

Classification: FV fully implemented and verified, IC implemented but incomplete, MS missing, MK mocked, EX external dependency, NV not verified by me (exists per docs, not read in code).

## 1. What exists today

- **Radiology is almost absent.** Only: `ClinicalOrderKind.IMAGING` and `ClinicalOrder` with `resultsJson`/`resultsPdfRelativePath` (`clinics-management/apps/api/prisma/schema.prisma` ~2321), `EncounterDocumentKind.RADIOLOGY`, a `RADIOLOGY` clinical specialty value, and web document categories. A doctor can record an imaging order and attach a PDF result in the Clinic. No referral object, no verification, no DICOM, no PACS, no report versions, no radiology tenant. (`grep -ril "dicom"` over code: no hits; docs only mention it in the Clinic PRD.)
- **The vertical pattern is "one product repo per vertical".** `kiorly-lab` and `kiorly-pharmacy` are separate NestJS and Prisma apps with their own database, a `BOUNDED_CONTEXTS` module list (`kiorly-lab/apps/api/src/modules/modules.registry.ts`), a kernel adapter for entitlements (`apps/api/src/kernel-adapter`), flag service (`apps/api/src/feature-flags`), an outbox, and a Kiorex integration module (`apps/api/src/integration`). Contracts come from the vendored `@kiorex/contracts` tarball. That is the closest thing to a framework today, but it is copy-pasted per product, not a shared package.
- **Standalone versus connected exists in Lab and Pharmacy**: `Tenant.integrationMode` is `STANDALONE | INTEGRATED` (`kiorly-lab/apps/api/prisma/schema.prisma` line 40); Pharmacy answers 403 `STANDALONE_MODE` on the e-Rx webhook. The word INTEGRATED there means "connected to Kiorex", NOT "department inside a hospital". The second dimension (independent organisation versus integrated department) is not modelled anywhere.
- **No department entity.** Pharmacy has `Branch`; Clinic uses `Clinic` as the branch; Lab has no branch model. A hospital with clinic, pharmacy, lab and radiology as departments of one organisation does not exist as a concept (`Organization.edition = CLINIC | NURSE` is the only variant mechanism, ADR-031).
- **Shared engines that exist**: Kiorex Pay (`kiorex-platform/apps/api/src/pay`, `@kiorex/pay-contract`), notifications and messaging adapters (KX-24, mocked), Passport identity (`kiorex-account`), AI gateway per product (`kiorex-platform/apps/api/src/ai-gateway`, KX-11), document storage and retention (KX-25), eRx referral pattern (snapshot, hash, revocation, prescriber gate; `_docs/erx/*`), Lab report verification v2 (ADR-064), Pharmacy engine (ADR-065), reference catalogues (ADR-063), Kiorex marketplace patterns for pharmacy and lab orders (`kiorex-platform/apps/api/src/pharmacy`, `.../lab`).

## 2. Gap table (spec section to state)

| Id | Spec | Target | Today | Class |
|---|---|---|---|---|
| G-01 | 3.1 | Kiorly independent of Kiorex | Lab and Pharmacy independent by `integrationMode`; Clinic independent | IC (pattern good, no shared enforcement test) |
| G-02 | 3.2 | One engine per vertical | Clinic, Pharmacy, Lab yes; Radiology none | MS |
| G-03 | 3.3 | Two dimensions, four combinations | Connectivity dimension in Lab/Pharmacy only; structure dimension missing | IC |
| G-04 | 3.4 | Group, organisation, branch, department, service unit hierarchy | Branch in Pharmacy only; no department; no group | MS |
| G-05 | 4.1 | Vertical registry and manifest | Lab `BOUNDED_CONTEXTS` is module metadata inside one app, not a vertical manifest | **FV (new, this stage)**: `kiorly-radiology/packages/vertical-framework`, 14 tests |
| G-06 | 4.2 | Capability catalogue | None | **FV (new)**: 25 capabilities mapped to the engine that owns each |
| G-07 | 4.3 | Shared platform engines | See 3 below | IC |
| G-08 | 4.4 | SDK and scaffold, sample vertical, conformance tests | None | **FV (new)**: generator CLI, reference scaffold vertical (status SCAFFOLD, never available), `runConformance` |
| G-09 | 5, 6 | Radiology Information System | None beyond Clinic imaging order | MS (domain core FV for state, referral, screening, scheduling checks, reporting; no persistence, API or UI) |
| G-10 | 7 | Digital referral with verification, tamper evidence, replay protection | eRx pattern exists in Clinic; nothing for imaging | **FV (domain)**: `referral.ts` with tamper, replay, forged-reference, cross-organisation and paper-trust tests; no API or DB |
| G-11 | 8 | Separate state machines, idempotent, concurrency-safe | None for radiology | **FV (domain)**: five machines, replay, version conflict |
| G-12 | 9 | PACS and DICOM abstraction (Orthanc, OHIF candidates) | None | IC: vendor-neutral port plus simulator only; no real DICOM; ADR-073 |
| G-13 | 10 | Edge Gateway | None; Lab gateway planned as L-P1-4 | MS; coordinate with Lab gateway (shared agent core, backlog R-P1-1) |
| G-14 | 11 | Cloud-agnostic imaging infra, tiering, residency | Region cells exist (`platform/data-cells.json` in Lab/Pharmacy); no imaging storage | MS, EX (cost decision) |
| G-15 | 12 | Radiologist workspace, viewer, dictation | None | MS |
| G-16 | 13 | Cross-vertical flows | Clinic `ClinicalOrder` LAB/IMAGING; Lab handoff exists; radiology side none | MS |
| G-17 | 14 | Marketplace vertical | Kiorex has pharmacy and lab modules (`kiorex-platform/apps/api/src/pharmacy`, `lab`); lab bookings still launch-locked (`kiorex.lab_bookings`) | MS; marketplace switch resolver FV (framework) |
| G-18 | 15 | Pay reuse | Pay engine and contract exist | NV for the radiology charge line; port defined (`PayPort`) |
| G-19 | 16 | Inventory, equipment | Lab/Pharmacy inventory and Lab quality/maintenance exist; radiology equipment availability rules FV (`scheduling.ts`) | IC |
| G-20 | 17 | AI agents, disabled clinical AI | KX-11 gateway; clinical AI disabled by rule | IC: manifest enforces `clinicalAiDefault: DISABLED` and `radiology.ai` flag; agents not built |
| G-21 | 18 | Premium capabilities flagged | None | Flags declared (launch-locked, default off) |
| G-22 | 19 | UI, RTL, design system | Design system exists (`_docs/DESIGN_SYSTEM_KIOREX_KIORLY.md`) | MS for radiology screens |
| G-23 | 20 | Super Admin vertical config with versioning, rollback, approval | Flag control plane exists (ADR-023/024); no vertical-level config with maker-checker | IC |
| G-24 | 21 | FHIR R4 interoperability | Docs only; Lab D-L09 recommends R4 mapping | MS |
| G-25 | 22 | Security tests listed | Per-product patterns; radiology none | MS (domain tests cover referral tamper, replay, forged reference, unauthorised sign, cross-org claim) |
| G-26 | 23, 24 | Scale, observability | Per-product | MS for radiology |
| G-27 | 26 | E2E across modes | `e2e/` exists for kx-test | MS for radiology |
| G-28 | 29 | Drive documentation sync | No Drive write done | Blocker B-1 |

## 3. Shared-engine reuse map (addendum section 3)

Defined as versioned ports in `kiorly-radiology/packages/radiology-domain/src/ports.ts` (`SHARED_ENGINE_PORTS`, 14 entries, each with where it lives today). Summary: Identity, Referral pattern, Workflow (typed machines), Pay, Notification, Document, AI reuse existing code; Patient, Organization, Booking, Inventory, Equipment, Analytics exist per product and need extension or a shared contract; **Insurance has no implementation anywhere** (port defined, Phase 1). No new engine is created for any of these.

## 4. Traced execution paths (what actually happens today)

1. *Doctor orders an MRI in the Clinic*: `ClinicalOrder(kind=IMAGING)` row, status DRAFT to ORDERED to RESULTS_READY set manually; result is a JSON blob and a PDF path. Nothing leaves the Clinic: no patient choice of provider, no external centre, no verification, no signed content. The order can be edited after the fact (same defect class as the eRx finding 2).
2. *Patient wants a scan in the marketplace*: Kiorex has no imaging service type or provider type. Pharmacy and lab marketplace flows are the templates.
3. *Paper referral at a radiology centre*: no product exists for the centre.

## 5. Duplicated or inconsistent implementations found

- "INTEGRATED" means two different things (connected to Kiorex in Lab/Pharmacy; department-in-hospital in the spec). The framework renames them: `structure` and `kiorex` (ADR-070). Existing enum values are not changed.
- Each product re-implements flag gate, kernel adapter, outbox, audit and integration auth. A shared package would remove that, but extracting it from Lab and Pharmacy is a refactor of live products; it is NOT done here (backlog R-P1-9, founder decision FD-R09).
- Report/referral verification is being built three times (eRx, Lab v2, radiology). The radiology implementation reuses the same design (opaque reference stored hashed, uniform public failure, attestor interface, revocation) but is code-independent today; convergence goes through the planned shared `verify.kiorex.com` (Lab D-L03).

## 6. Risks and constraints that shape the design

Regulatory: radiology reports, DICOM storage and imaging viewers in Egypt, UAE and KSA are device and licensing questions; nothing here claims validation. Orthanc is GPL (service boundary required); OHIF is MIT but states it is not FDA cleared or CE marked, so diagnostic use needs a validated viewer decision (ADR-073, FD-R04). No tax-authority reporting (ADR-011) applies to radiology billing exactly as everywhere.
