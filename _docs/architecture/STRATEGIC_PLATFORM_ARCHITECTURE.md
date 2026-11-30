# Kiorly Healthcare Operating System — Strategic Platform Architecture

Version 1.1, 30 Nov 2026. The Google Docs copy in Drive was published from version 1.0 plus the same-day updates; this repository file is authoritative. Status: engineering reference. The decisions in it are Proposed ADRs (ADR-070, 074, 096) awaiting founder signature. Every statement is marked by evidence status:

- **DONE**: in code and tested.
- **PARTIAL**: started, with known gaps.
- **PLANNED**: in the backlog, not built.
- **FLAGGED**: built behind a flag that is off.
- **BLOCKED**: needs a founder decision, an external party or validation.

Companion documents:
- [Kiorly Vertical Development Golden Path](GOLDEN_PATH.md)
- [Kiorly Architecture Standards and Engineering Guardrails](ARCHITECTURE_STANDARDS_AND_GUARDRAILS.md)
- [Capability ownership matrix](CAPABILITY_OWNERSHIP_MATRIX.md)
- [ADR-074](../adr/ADR-074-three-layer-platform-architecture.md)
- [ADR-096](../adr/ADR-096-live-product-kvf-manifests-and-workspace-fitness.md)

## 1. Strategy in one paragraph
Build the healthcare platform once, reuse shared capabilities across every vertical, integrate each vertical through versioned contracts, and sell each vertical on its own. Kiorly runs without Kiorex. Kiorex is an optional marketplace, acquisition and orchestration channel. The three layers are **logical**. Phase 0 keeps one deployable per product (a modular monolith) plus the Kiorex platform, and no layer adds a network hop.

## 2. The three layers

```mermaid
flowchart TB
  subgraph CH[Presentation and integration channels]
    W1[Kiorly web apps] --- W2[Kiorly staff app] --- W3[Kiorex web and mobile] --- W4[Ops console and super admin] --- W5[Partner and HMAC APIs]
  end
  subgraph L1[Layer 1: vertical domain engines, one per vertical]
    C[Clinics Engine<br/>clinics-management] --- P[Pharmacy Engine<br/>kiorly-pharmacy] --- L[Laboratory Engine<br/>kiorly-lab] --- R[Radiology Engine<br/>kiorly-radiology] --- D[Dental Engine<br/>kiorly-radiology/packages/dental-domain]
  end
  subgraph L2[Layer 2: Kiorly Vertical Framework, libraries and contracts, no runtime service]
    K1[manifest + validator] --- K2[registry] --- K3[operating-mode resolver] --- K4[conformance suite] --- K5[scaffold CLI] --- K6[kiorex-contracts: OpenAPI, events, flag catalogue]
  end
  subgraph L3[Layer 3: shared platform engines]
    S1[Identity: Kiorex Passport] --- S2[Pay: Kiorex Pay] --- S3[Flags and entitlements: control plane + kernel] --- S4[Notifications] --- S5[Marketplace integration] --- S6[Patient identity: kiorex-patient-identity] --- S7[eRx core: kiorex-erx-core] --- S8[Audit, documents, analytics, AI gateway]
  end
  CH --> L1
  L1 -->|typed ports, versioned contracts| L2
  L1 -->|HMAC REST + outbox events| L3
  L2 -.->|describes, validates; never calls| L3
```

| Layer | What it is in code | Status |
|---|---|---|
| L1 Clinics | `clinics-management` (NestJS + Prisma), deployed on kx-test with one real organization | DONE, BETA |
| L1 Pharmacy | `kiorly-pharmacy` | DONE, BUILD (not deployed) |
| L1 Laboratory | `kiorly-lab` (api, gateway, web) | DONE, BUILD |
| L1 Radiology | `kiorly-radiology` domain and API slice | PARTIAL, BUILD |
| L1 Dental | `kiorly-radiology/packages/dental-domain`, built by the Dental session (ADR-095) | PARTIAL, BUILD |
| L2 KVF | `kiorly-radiology/packages/vertical-framework` 1.2.0 | DONE as a library |
| L2 registry | `kiorex-v2/platform/registry` (all Phase 0 verticals) | DONE |
| L2 contracts | `kiorex-contracts` 1.20.0 (with a compatibility gate against the previous release) | DONE |
| L3 engines | See the [ownership matrix](CAPABILITY_OWNERSHIP_MATRIX.md) | PARTIAL: duplication recorded as G-01 and G-02 |

## 3. System context

```mermaid
flowchart LR
  Pt[Patient] --> KX[Kiorex<br/>marketplace, Pay, vault]
  Prov[Provider staff] --> KY[Kiorly products<br/>Clinic, Pharmacy, Lab, Radiology, Dental]
  Ops[Kiorex ops and super admin] --> KX
  KX <-->|HMAC REST + signed webhooks, outbox| KY
  KX --> PSP[PSPs: Paymob, Fawry, InstaPay<br/>mock until go-live]
  KX --> MSG[WhatsApp, SMS, email<br/>mock until go-live]
  KY --> Dev[Analyzers, modalities<br/>via Lab gateway and edge gateway]
  KX --> IdP[Kiorex Passport OIDC]
  KY --> IdP
```

## 4. Container and deployment view (Phase 0)
- **One deployable per product.** Each runs as an API container, a web build and a worker inside the same process, with its own PostgreSQL database. The fitness test checks the separate databases (DONE).
- **Gateway agents:** Lab gateway and the Radiology edge gateway are separate agents at the provider site. They connect outbound only (ADR-091).
- **Infrastructure as code:** OpenTofu with one switch, `provider_name = aws | huawei`. Modules: `network`, `compute_host`, `database`, `static_site`, `cdn_api_edge`, `secrets`, `monitoring_alarms`, `budget_alarm`, `container_registry`. Environments:
  - kx-test: AWS.
  - kx-pilot: AWS.
  - kx-pro: Huawei, Egypt.

  Nothing has been applied (`infra/tofu/README.md`). BLOCKED on the founder.
- **Service extraction criteria (ADR-074):** extract a module only when one of these is evidenced by measurement:
  - independent scaling;
  - security isolation;
  - failure isolation;
  - a specialised runtime;
  - separate team ownership;
  - an independent release cadence.

  Today's candidates are the imaging data plane (Orthanc) and AI inference. Nothing else qualifies.

## 5. Dependency direction (enforced)

| Rule | Check | Status |
|---|---|---|
| KVF imports no vertical | `kiorly-radiology/test/architecture.test.ts` | DONE |
| Verticals import only themselves, KVF and published packages | same, plus `platform/test/fitness.test.ts` (all repos) | DONE |
| No relative import escapes a product repo | `fitness.test.ts` | DONE, mutation-checked |
| No product names another product's database | `fitness.test.ts` | DONE, mutation-checked |
| `@aws-sdk` only in `src/platform/adapters` | `fitness.test.ts` | DONE, mutation-checked |
| No import cycles | radiology `architecture.test.ts` (KVF packages: zero); `fitness.test.ts` ratchet per product | DONE as a ratchet (mutation-checked). Baseline files in cycles: Clinic 4, Kiorex platform 69 (one tangled cluster), Passport 2, Lab 0, Pharmacy 0. A count may go down, never up |
| Breaking API or event changes | `platform/test/contracts-compat.test.ts` compares HEAD with the previous release tag (removed path, method, operationId, schema, property, enum value or event; type change; newly required). Plus per-release `kiorex-contracts` tests; majors pinned at 1 | DONE. 1.18.0 to 1.20.0 is additive |

## 6. Organisation hierarchy and operating modes
There are two independent dimensions, resolved by one function, `resolveOperatingMode`:
- **Structure:** independent organisation or integrated department.
- **Kiorex:** connected or disconnected.

```mermaid
flowchart TB
  Org[Organisation = tenant] --> Br[Branch] --> Dep[Department: clinic, pharmacy, lab, radiology, dental]
  Dep --> Svc[Service]
  Org -. marketplace switch .-> MS{acceptNew}
  Br -. switch .-> MS
  Dep -. switch .-> MS
  Svc -. switch .-> MS
  MS -->|all on + Kiorex connected + reachable + vertical flag| Mkt[Marketplace active]
```

- **Most restrictive switch wins.** Switching off stops new marketplace intake only. It keeps existing appointments, unsettled money, audit records and clinical obligations, and patients are notified (the `IN_FLIGHT` policy). DONE in the resolver and conformance.
- **Kiorex outage pauses new marketplace intake only.** It never removes an internal capability. Every Phase 0 manifest is checked for this (67 checks per vertical).
- **The section 8 hospital example is a test:** clinic connected, pharmacy disconnected, lab connected, radiology connected. Under one organisation each resolves independently, with the patient registry and billing shared through the host (`platform/test/registry.test.ts`). DONE at the resolver level.
- **Department is an attribute, not a tenant.** A department model exists in no product yet (R-P0-2). PLANNED.

## 7. Data ownership

| Entity | Owner | Others hold |
|---|---|---|
| Appointment (authoritative slot) | Clinic (ADR-005) | Kiorex holds plus a reference |
| Clinical encounter | Clinic | Hashes and ids in events |
| Prescription | Clinic issues; eRx core verifies | Pharmacy: dispensing record |
| Lab order, specimen, result | Lab | Clinic: order reference plus released result share |
| Imaging exam and report | Radiology | Clinic: referral reference |
| Dental chart and treatment plan | Dental | Not published yet |
| Payment, ledger, settlement | Kiorex Pay; PSP vendor formats in `@kiorex/pay-contract/psp-vendors` (0.2.0) | Products: payment references. Lab and Pharmacy consume the shared vendor formats (G-01 step 1 done); Clinic and Kiorex still have their own |
| Person identity | Kiorex Passport and `kiorex-patient-identity` | Product registries keep their own records, matched by opaque key |

- Events carry ids, hashes and closed codes, never PHI. Checked for Radiology events (fitness) and for contracts (contract tests).
- Cross-organisation sharing goes through consent records and signed share links (Clinic record share, Lab result share). It is audited.

## 8. Tenant isolation and security
- **Database isolation:** every product has its own database. PostgreSQL row-level security is used only by the Radiology and Dental API slices (`apps/api/migrations/001_init.sql`, `apps/dental-api/migrations/001_init.sql`). Clinic, Pharmacy, Lab and Kiorex filter by tenant in application code: a grep on 30 Nov found no `CREATE POLICY` in them. Adding RLS as defence in depth in the live products is PLANNED and needs FD-R09.
- **Tests:** every database-owning product has tenant-isolation and authorization tests. The fitness check confirms presence only; it doesn't measure coverage.
- **Authorization:** Lab and Pharmacy check fine-grained permissions. Clinic checks roles (G-04). Safety-critical permissions are locked per tenant (Pharmacy `LOCKED_PERMISSIONS`). Safety controls are never flags (ADR-025).
- **Clinical AI** defaults to DISABLED in every manifest. The validator rejects any other value, and the fitness test scans the runtime code.

## 9. Configuration control plane
- **Flags:** the flag catalogue lives in `kiorex-contracts`. Evaluation runs in the Kiorex control plane at global, market and organisation scope, and products consume a signed snapshot. Launch-locked flags need gate evidence (ADR-024). DONE.
- **KVF 1.1 binding:** a manifest names its catalogue keys, so there is one naming scheme. DONE.
- **Branch, department and service switches** are typed in the resolver. Persistence in products is PLANNED.
- **Config versioning, maker-checker and rollback** for vertical configuration is PLANNED (A-P1-4).

## 10. SDK (KVF)
KVF contains:
- the manifest and validator (37 rule codes);
- the registry (dependency order, cycles, event collisions);
- the operating-mode resolver;
- the conformance suite;
- the scaffold CLI;
- since 1.2, the state-machine, charting, plans and work-order primitives contributed by Dental.

It lives inside `kiorly-radiology`, and extracting it to its own repo is PLANNED. KVF is consumed by relative workspace imports. It is not yet a published package.

## 11. Architecture KPIs (baseline 30 Nov 2026, `node platform/kpi/baseline.ts`)

| KPI | Baseline |
|---|---|
| Verticals with a validated manifest | 5 of 5 Phase 0 verticals in the registry (Clinic, Pharmacy, Lab, Radiology, Dental), plus the reference vertical; each passes 67 conformance checks |
| Capabilities consumed (of 30) | Clinic 23, Pharmacy 17, Lab 22, Radiology 25, Dental 29 |
| Shared capabilities implemented more than once | PSP vendor adapters: was 4 repos (329 lines), now 2 (Clinic, Kiorex platform; 197 lines) after G-01 step 1 |
| | Flag client in 3 repos (719 lines) |
| | Outbox in 4 repos (543 lines) |
| | Audit in 3 repos (379 lines) |
| | Kernel adapter in 2 repos (346 lines) |
| Architecture rule violations | 0 new; known ones listed by gap id |
| Scaffold for a new vertical | 4 files, 61 lines |
| Existing modules changed to register a vertical | 0 |
| Infrastructure cost, lead time, regression rate, reliability, marketplace integration time | Not measured: no evidence yet |

## 12. Final architecture review (30 Nov 2026)

**Keep:**
- Modular monolith per product.
- KVF as a library with no runtime service.
- Contracts as the only coupling.
- One resolver for all operating modes.

**Unnecessary complexity avoided:**
- No service per shared engine.
- No dynamic plugin loader.
- No rules in the database.
- No renaming of working engines.

**Real problems, in priority order:**
1. **G-01 payment-provider duplication.** Step 1 is done: Lab and Pharmacy now use `@kiorex/pay-contract/psp-vendors` 0.2.0, with tests unchanged (412 and 340 green). Step 2 is open: Clinic and the Kiorex platform still have their own differently shaped adapters, which need adapter work. Both products are deployed. The messaging vendor copies (WhatsApp, SES, Twilio, push and the AWS signer, byte-identical in Lab and Pharmacy) belong to the Notification engine, as G-01b.
2. **G-02 plumbing copies.** Each fix has to be made 3 or 4 times. Extract one package at a time.
3. **KVF lives inside the Radiology repo.** Two verticals (Radiology and Dental) and the workspace registry now depend on it, so extract it to its own repo and package once Dental's 1.2 work settles.
4. **Contract diff gate and cycle check: done** (A-P0-3b). The Kiorex platform's 69-file import cluster is the largest coupling hotspot, so break it before extracting any module from that monolith.
5. **Single points of failure:** the Kiorex control plane is already fail-static (cached snapshot). There is a single host per environment in kx-test by design (cost), with no HA until kx-pro.
6. **Developer experience:** the registry, conformance, fitness and contract checks run in about 4 s with no dependencies. Keep them that fast.

## 13. Roadmap
- **A-P0 (done 30 Nov):**
  - ADR-074;
  - ownership matrix;
  - fitness checks for all repos;
  - KPI baseline;
  - manifests for the live products;
  - guardrail pointers in agent files.
- **A-P1, with FD-R09:**
  - G-01 Pay vendor extraction;
  - G-02 shared plumbing packages;
  - manifests moved into product repos;
  - Clinic permission catalogue (G-04);
  - re-homing shared flags (G-03);
  - one marketplace integration contract (A-P1-2);
  - configuration control plane (A-P1-4);
  - shared app shell and dynamic navigation (A-P1-5);
  - KVF extracted to its own repo.
- **BLOCKED:**
  - CI: the `WORKSPACE_READ_TOKEN` secret cannot read `kiorly-radiology`, `kiorex-patient-identity` or `kiorex-erx-core`. The founder must add them to the fine-grained token; until then `architecture.yml` fails at checkout;
  - Editing the existing KX PDFs in Drive: no Docs editor connector, and PDFs are not editable. These documents are published as new Google Docs in `03 — Technical Documents/Kiorly Platform Architecture (three layers, 30 Nov 2026)`;
  - infrastructure apply;
  - clinical and regulatory validation.
