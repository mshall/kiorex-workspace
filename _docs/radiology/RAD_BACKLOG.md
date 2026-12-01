# Radiology (Kiorly RM) and Vertical Framework: architecture recommendation and phased backlog

Companion to `RAD_GAP_ANALYSIS.md` (rows G-nn). Date 30 Nov 2026. Sizes: S up to 2 days, M 3 to 5, L 1 to 2 weeks, XL over 2 weeks of one agent. Standing rules for every item: no deploy, no tofu apply, no secrets, no paid cloud or external integration without the founder's go-ahead, synthetic or de-identified data only, never touch Dr Ahmed Shall's live Clinic data, fail-safe defaults, clinical AI stays disabled, never claim device, clinical or regulatory validation that was not done, reuse engines, existing tests keep passing, migrations additive.

## 1. Architecture recommendation

1. **Radiology is its own product repo, `kiorly-radiology`**, same stack and pattern as Lab and Pharmacy (NestJS 12, Prisma 7, PostgreSQL, own database, HMAC REST plus outbox to Kiorex). It holds **one Radiology Engine (KRE)**; standalone, integrated-department and connected modes are configuration (ADR-070, ADR-071). Local git repo created; **not pushed to GitHub** (needs the founder: FD-R01).
2. **The Vertical Framework (KVF) is a pure TypeScript package** `@kiorly/vertical-framework`: manifest types and validator, controlled registry with dependency order, capability catalogue, operating-mode resolver, marketplace switch resolver with a fixed in-flight policy, scaffold generator, conformance suite. No database, no network, no framework dependency, so Clinic, Lab and Pharmacy can adopt it later by vendored tarball exactly like `@kiorex/contracts`. It is not a microservice (ADR-070).
3. **Two dimensions, one resolver.** `structure` (INDEPENDENT_ORGANIZATION | INTEGRATED_DEPARTMENT) and `kiorex` (CONNECTED | DISCONNECTED) are inputs to `resolveOperatingMode`; there is no per-mode code path. A department is not a tenant: an integrated department shares the host organisation's patient registry, administration and consolidated billing but keeps department-level permissions and reporting.
4. **Five separate state machines** (referral, booking, examination, report version, payment) with idempotency keys and optimistic versions; cross-machine rules live in explicit guards, and the payment state is never a clinical gate (ADR-072).
5. **Referral trust levels**: DIGITAL_ATTESTED (Kiorly-issued, verified credential), MANUALLY_CONFIRMED (staff checked, recorded method), UNVERIFIED_EXTERNAL (paper). A QR is an opaque reference stored hashed; it proves nothing alone: disclosure needs patient identity proof and binds to one centre.
6. **Imaging data plane separate from the transactional plane (ADR-073).** Vendor-neutral `PacsAdapter` port; Orthanc is the leading Kiorly-managed candidate and OHIF the leading viewer candidate, both subject to the checks in the ADR; provider-managed PACS and manual upload are adapters of the same port. Binaries never enter PostgreSQL. DICOM never exposed to the internet; access through the Edge Gateway (outbound only) or a private endpoint.
7. **Edge Gateway shares an agent core with the Lab Gateway (Lab L-P1-4)** rather than a second agent; compatibility matrix with validation status SIMULATED, PROTOCOL_TESTED, HARDWARE_VALIDATED; no remote control of devices (ADR-069).
8. **Alternatives rejected**: separate microservice per capability (violates no-new-service direction); radiology inside Clinic (Clinic is the appointment system of record for clinics, a standalone centre is a different tenant type); building a DICOM server (spec forbids); one generic status enum (spec forbids).

## 2. Phased backlog

Dependencies use ids. Owner means the single agent allowed to edit those paths at one time.

### Phase 0: independently achievable foundation (before any real device or provider)

| Id | Item | Gaps | Size | Depends | Owner | Status |
|---|---|---|---|---|---|---|
| R-P0-0 | Gap analysis, ADRs 070 to 073, backlog, founder decisions | all | M | none | docs | **Done 30 Nov 2026** |
| R-P0-1 | Vertical Framework: registry, manifest validator, capability catalogue, operating modes, marketplace switches, scaffold CLI, conformance, reference scaffold vertical | G-05..G-08, G-03 | L | none | kiorly-radiology | **Built and tested (14 tests)** |
| R-P0-1b | Radiology domain core: state machines, modalities, referral verification, screening, equipment slot rules, report versioning and signing, critical findings, guards, event contracts, PACS port plus simulator, manifest | G-09..G-11, G-19 | L | R-P0-1 | kiorly-radiology | **Built and tested (29 tests)** |
| R-P0-2 | Persistence and API: tenant and org/branch/department model, referral and exam services, RBAC, audit, outbox, idempotency, Postgres exclusion constraint for equipment slots | G-04, G-09, G-10 | XL | R-P0-1b, FD-R01 | kiorly-radiology | **Built and tested locally (40 e2e tests, ADR-075)**; remaining: R-P0-2b NestJS controllers and Prisma mapping, OpenAPI export, Passport auth, healthcare group level |
| R-P0-3 | Reporting service: worklists, versions persisted, sealed PDF with verification (reuse Lab v2 design), critical-finding escalation worker with non-push fallback | G-15 | L | R-P0-2 | kiorly-radiology | **Partly built**: versions, signing, release, amendment, critical findings with escalation worker and fallback, patient access (tested); remaining: sealed PDF with public verification, per-centre custom templates (built-in empty-heading layouts exist), peer review, dictation |
| R-P0-4 | Booking and resources on the existing Booking engine contracts; equipment status feeds; Clinic referral contract `RadiologyReferralIssued` (new event in `kiorex-contracts`, additive minor version) and Clinic issue side reusing the eRx snapshot/prescriber gate | G-16 | L | R-P0-2, FD-R02 | clinics-management + contracts + kiorly-radiology | Not started |
| R-P0-5 | **1 Dec 2026: DICOMweb adapter (QIDO/WADO/STOW), per-tenant config by secret reference, TLS/mTLS, viewer launch with read-only proxy, report attach-back as DICOM SR, MWL item builder and MPPS mapping, tested against a real local Orthanc 1.13.1 and OHIF (ADR-098, `RAD_PACS_DRIVE_INTEGRATION.md`).** Earlier: PACS (port, ingest, reconcile, manual upload **built and tested with a simulator**); remaining (superseded where marked): Orthanc adapter against a LOCAL containerised Orthanc with public test datasets only (re-verify version, licence, CVEs first); manual upload; accession and reconcile service; integrity and duplicate handling | G-12 | L | R-P0-2, FD-R04 | kiorly-radiology | Not started |
| R-P0-6 | Radiologist workspace (web): worklists, viewer embed (OHIF behind a flag, labelled "not for diagnostic use" until FD-R04), report editor, AR/EN RTL | G-15, G-22 | XL | R-P0-3, R-P0-5 | kiorly-radiology web | **Partly built (1 Dec 2026)**: bookings, patients with Passport, technician and radiologist worklists, report draft/sign/release, viewer launch and PACS/Drive workspace (all EN/AR RTL, axe-clean); new: read-only day Schedule by equipment (`GET /v1/schedule`), empty-heading report layouts. Remaining: drag-to-reschedule calendar, embedded OHIF pane in the report editor, per-centre custom layouts |
| R-P0-7 | Reception, technician and manager screens, queue, screening UI, QC workflow | G-09 | L | R-P0-2 | kiorly-radiology web | Not started |
| R-P0-8 | Pay: payment mirror, cash, online via `PayPort`, deposit, refunds, failure; payment never gates clinical state | G-18 | M | R-P0-2 | kiorly-radiology | **Built and tested against a fake Pay port**; remaining: real Kiorex Pay adapter, reconciliation, commission and settlement, invoices |
| R-P0-9 | Analytics and KPIs: volume, TAT, utilisation, critical acknowledgement time; definitions doc | G-26 | M | R-P0-3 | kiorly-radiology | Partly: `financeSummary` only |
| R-P0-10 | Kiorex marketplace: imaging service type, provider verification, listing gated on the framework switches (org, branch, department, service), launch-locked flag `kiorex.radiology_bookings` | G-17 | L | R-P0-4, FD-R05 | kiorex-platform | **Built behind the launch-locked flag against a MOCKED adapter** (30 Nov 2026; `kiorex-platform/Docs/IMAGING.md`: verification maker-checker, switch-gated listing, referral-only booking, 1.19.0 referral events); remaining: real adapter and signed radiology webhook source, UI, payment and commission (FD-R05), vendor contracts 1.19+ |
| R-P0-11 | Super Admin vertical config: versioned configuration, maker-checker, rollback | G-23 | L | R-P0-2 | kiorex-platform ops | Not started |
| R-P0-12 | Security test pack: cross-tenant, IDOR, shared links, unauthorised image and report access, upload malware handling | G-25 | M | R-P0-2.. | kiorly-radiology | **Built (15 tests)**; remaining: scanning tools, threat model, pen test |
| R-P0-13 | E2E for the four operating modes and the clinical flow list (spec 26), regression of Clinic, Pharmacy, Lab | G-27 | L | R-P0-2..8 | e2e | Not started |

### Phase 1

| Id | Item | Size | Depends |
|---|---|---|---|
| R-P1-1 | Edge Gateway: **core library built and tested (encrypted queue, dedupe, retry, reconcile, no device control, compatibility matrix)**; remaining: agent shell, DICOM listener, store-and-forward, mTLS, compatibility matrix | XL | R-P0-5, FD-R06 |
| R-P1-2 | Teleradiology marketplace and second opinions, peer review | XL | R-P0-3, FD-R07 |
| R-P1-3 | Insurance engine port implementation, claims | XL | FD-R08 |
| R-P1-4 | FHIR R4: **mapping for 4 resources built (shape-checked only)**; remaining: other resources and conformance tests (ImagingStudy, DiagnosticReport, ServiceRequest, ...), HL7 v2 ORM/ORU adapter | L | R-P0-3 |
| R-P1-5 | Portable and home imaging via the home-visit orchestration | L | R-P0-4 |
| R-P1-6 | DICOM Modality Worklist and MPPS, expanded connectors. **Pure parts done 1 Dec 2026** (worklist item builder verified by a real C-FIND against Orthanc's worklist SCP; MPPS-to-exam-event mapping); the network SCPs and a real modality remain | L | R-P1-1 |
| R-P1-7 | Lab and Pharmacy cross-vertical links (lab results for contrast screening as references only, prescription requests via the eRx path) | M | R-P0-4 |
| R-P1-8 | Radiology capacity marketplace, enterprise imaging foundations | L | R-P0-10 |
| R-P1-9 | Extract the repeated per-product plumbing (flag gate, kernel adapter, outbox, integration auth) into a shared vendored package; adopt KVF in Clinic, Lab, Pharmacy manifests | XL | FD-R09 |

### Phase 2 (validated capabilities only)

Diagnostic imaging AI behind validation and regulator approval (R-P2-1), enterprise imaging networks and federated search (R-P2-2), predictive equipment analytics (R-P2-3), research datasets on de-identified data (R-P2-4), regional model deployment (R-P2-5).

## 3. Critical path and parallel ownership

Critical path: R-P0-2 (persistence and API) then R-P0-3 and R-P0-5 in parallel, then R-P0-6 and R-P0-10, then R-P0-13. The founder decisions FD-R01 (repo and GitHub), FD-R04 (viewer and PACS licensing posture) and FD-R05 (marketplace policy) gate the first real deliverables.

| Area | Single owner while in flight | Must coordinate with |
|---|---|---|
| `kiorly-radiology/**` | the radiology agent | none |
| `kiorex-contracts` radiology events | the radiology agent, one minor release | Lab session and eRx P1 agent (same repo, additive only; pull and rebase) |
| Clinic referral issue side | the radiology agent, after eRx P1 merges (shares the snapshot/prescriber gate code) | eRx P1 agent |
| Lab gateway agent core | Laboratory session | Radiology Edge Gateway (R-P1-1) reuses it; do not fork |
| `kiorex-platform` marketplace and ops | radiology agent, one PR at a time | Lab marketplace unlock work |
| `_docs/radiology/**` | the radiology agent | none |

Capacity assumption (labelled estimate, not a measurement): a typical imaging study is tens to hundreds of megabytes; storage cost and the Egyptian and Gulf residency position are inputs to FD-R10, so no capacity numbers are asserted here.

## 4. Platform (three-layer) programme, from the founder's standardization brief (30 Nov 2026)

Gap summary against the brief (detail in ADR-074 and `_docs/architecture/`): Layer 1 engines exist for Clinics, Pharmacy and Lab, radiology domain core started; Layer 2 KVF built as a package, adopted by no existing vertical yet; Layer 3 capabilities exist per product with the duplication shown in the ownership matrix. Not touched on purpose: working Clinic, Pharmacy, Lab and Kiorex code.

| Id | Item | Size | Depends |
|---|---|---|---|
| A-P0-1 | ADR-074, ownership matrix, standards document | S | none | **Done** |
| A-P0-2 | Architecture fitness functions for the new packages (7 tests, mutation-checked) | S | none | **Done** |
| A-P0-3 | Extend fitness functions to Clinic, Lab, Pharmacy, Kiorex (module boundaries, no cross-product DB or import, contract and event schema compatibility, tenant-isolation and authorization test presence, ADR-presence check) as CI checks | L | none (read-only) | **Done** 30 Nov (ADR-096, `platform/test/fitness.test.ts`, CI `architecture.yml`). A-P0-3b done the same day: contract compatibility gate and import-cycle ratchet |
| A-P0-4 | Add the guardrail pointer to workspace `CLAUDE.md` and `AGENTS.md` and each product's agent file | S | none | **Done** 30 Nov for the workspace root (inherited by every product directory under it) |
| A-P0-5 | KPI baseline measurement script (see below) | M | none | **Done** 30 Nov: `node platform/kpi/baseline.ts` |
| A-P1-1 | Author KVF manifests for Clinics, Pharmacy and Lab (descriptive, no behaviour change), run conformance against them, map `IntegrationMode` to `kiorex` connectivity | M | FD-R09 for moving them into product repos | **Done (workspace registry)** 30 Nov: `platform/registry/manifests`, facts read from product sources, KVF 1.1 flag bindings. Moving them into the product repos still needs FD-R09 |
| A-P1-2 | One marketplace integration contract shape across Lab, Pharmacy, Radiology (provider onboarding, publication, availability, settlement) | XL | R-P0-10 |
| A-P1-3 | Shared inventory and equipment contracts; evaluate consolidating the two inventory implementations | XL | A-P1-1 |
| A-P1-4 | Configuration control plane: versioned config, maker-checker, rollback, audit in Kiorex ops | L | R-P0-11 |
| A-P1-5 | Shared app shell and dynamic vertical navigation in the staff app | L | A-P1-1 |
| A-P2-1 | Final independent architecture review after implementation (complexity, SPOFs, cost) | M | all | First pass 30 Nov in `STRATEGIC_PLATFORM_ARCHITECTURE.md` section 12 |
| A-P1-6 | G-01: extract the Paymob and Fawry vendor kit into one Pay-owned package (Lab and Pharmacy copies are byte-identical), no behaviour change | M | FD-R09  **Step 1 done** 30 Nov for Lab and Pharmacy (pay-contract 0.2.0). Step 2 Clinic and Kiorex open |
| A-P1-8 | G-01b: messaging vendor kit (WhatsApp, SES, Twilio, push, AWS signer) is byte-identical in Lab and Pharmacy; move it to a Notification-engine package | M | none |
| A-P1-9 | Break the 69-file import cycle in `kiorex-platform` (fitness ratchet baseline) | M | none |
| A-P1-7 | Extract KVF from `kiorly-radiology` into its own repo and package (Radiology, Dental and the workspace registry depend on it) | M | Dental KVF 1.2 settled |

**KPI baseline measured so far (30 Nov 2026, only what is evidenced):** verticals with a KVF manifest: 1 real (radiology, BUILD) plus 1 reference (SCAFFOLD), 0 of 3 existing products; architecture rule violations in the new packages: 0 (7 fitness tests); duplicated plumbing per product (non-test lines, Lab / Pharmacy): flags 270 / 237, kernel adapter 180 / 234, outbox 176 / 136, audit 80 / 76; existing modules modified to register the reference vertical: 0 (conformance and registry tests); generated scaffold: 57 lines in 4 files. Not measured and therefore blank: infrastructure cost per organization or vertical, deployment lead time, regression rate, reliability, time to integrate with the marketplace.

## 5. Integrations added 1 Dec 2026

| Id | Item | Status |
|---|---|---|
| R-INT-1 | Google Drive export to the tenant's own Drive (consent, `drive.file`, encrypted token by reference, resumable upload, retry, dead-letter, disconnect) | **Built against a mock server and clicked through in a real browser.** Needs the founder's OAuth client id and secret, redirect URI, a real test account run |
| R-INT-2 | Real vendor PACS qualification (dcm4chee, Sectra, PostDICOM, Huawei/on-premise) | Needs vendor endpoints; DICOMweb is proven against Orthanc only |
| R-INT-3 | Streaming WADO and ZIP for large studies; Google Picker for choosing an existing folder; sealed-PDF attach-back | Not started |
| R-INT-4 | KMS-backed `SecretStore` (AWS KMS on test, Huawei DEW in Egypt) | Not started; interface and Postgres store done |
