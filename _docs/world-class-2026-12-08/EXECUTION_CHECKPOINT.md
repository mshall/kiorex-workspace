# World-Class Vertical Product Excellence v2.0 — EXECUTION_CHECKPOINT

**Programme start:** 8 December 2026  
**Independent audit baseline:** 8 December 2026  
**Canonical folder:** `_docs/world-class-2026-12-08/`  
**Status vocabulary:** PLANNED · BUILT · FIXTURE_TESTED · SIMULATED · LOCAL_E2E_TESTED · DEPLOYED · ENABLED · UNVERIFIED · BLOCKED · NOT_APPLICABLE

## Concurrent programmes (do not interrupt)

| Programme | Folder | Rule for this session |
|---|---|---|
| Enterprise Insurance (E34) | `_docs/insurance-2026-12-08/` | Wave 2 close-out; do not rewrite insurance adapters/flags; consume results only |
| Final Engineering Closure | `_docs/final-closure-2026-12-07/` | RC freeze; launch-locked flags stay OFF; no live enablement |
| Strategic Risk Mitigation | `_docs/risk-mitigation-2026-12-07/` | Docs + OFF scaffolds; enablement NO-GO |
| Prior World-Class (4 Dec) | `_docs/verticals/` | Reassess; do not inherit maturity scores without verification |

## Standing execution constraints

- No deploy-triggering Clinic `main` push without explicit founder authorization (use `[skip ci]` if shipping Clinic docs/code under freeze).
- No flag ON, no live Pay, no live messaging, no real analyzer/PACS credentials.
- Never touch Dr Ahmed Shall live PHI/S3.
- Shared-first: check `@kiorex/engines`, KVF, contracts before vertical copies.
- Protect dirty local trees (workspace has unrelated dirty closure/traceability files and worktrees).

## Wave status

| Wave | Status | Notes |
|------|--------|-------|
| 0 Independent discovery | **CLOSED (session cut)** | Baselines + Rad/Lab audits + scorecards + residual risks; full Part XVII artefact set still growing |
| 1 Shared product excellence | OPEN | UX / migration depth deferred |
| 2 Financial + BI | **FOUNDATION SHIPPED** | engines **0.18.0** vendored to Clinic/Pharmacy/Lab/Rad/Dental/Platform; UI Control Centers still OPEN; FI product NO-GO. Platform insurance PR **#16** + LH **#17** merged 8 Dec tip `546e4e71` (unrelated to FI UI) |
| 3 Clinic + Pharmacy | PLANNED | After Wave 0 scorecards |
| 4 Laboratory + Dental | PLANNED | Lab dedicated matrix is a Wave 0 hard requirement |
| 5 Radiology + Nurse | PLANNED | Radiology local source now accessible |
| 6 Ecosystem | PLANNED | Insurance via E34; Pay via payments programme |
| 7 Qualification | PLANNED | Evidence labels only |
| 8 Commercial / pilot | PLANNED | Founder gates |

## Wave 0 findings (partial — evidence accumulating)

### Prior world-class claims (4 Dec) — methodological reassessment

Source: `_docs/verticals/gap-table.json` (74 rows: 29 MUST / 40 SHOULD / 5 NICE).

| Observation | Evidence | Implication for v2 |
|---|---|---|
| Laboratory absent from `totals.perVertical` | Only Dental, Radiology, Nurse, Physio, Pharmacy counted | Dedicated Lab competitive matrix required (this programme §38) |
| Dominant evidence token is FIXTURE_TESTED (~68/74 rows) | Session status blobs in gap-table | Do not treat as L4/L5 or GA |
| LOCAL_E2E_TESTED rare (~6 rows) | Same | Workflow depth still under-proven for many claims |
| PARTIAL / OFF / BLOCKED / PROTOCOL_TESTED remain | e.g. R08 embed PARTIAL, R09 SCOPE_RECORDED, S22 OFF, dental imaging PARTIAL | Shallow ≠ complete |
| Clinic CM01–CM41 approved but flags OFF | `clinic-modifications.json` + founder DECISIONS.json | Ship behind per-org gates only |
| Insurance moved to separate E34 programme (8 Dec) | `_docs/insurance-2026-12-08/` | Do not duplicate RCM here |

### Repository baselines (local, 8 Dec 2026)

See `REPO_BASELINES.json`. Highlights:

| Repo | Branch | Short SHA | Dirty | vs origin/main |
|---|---|---|---|---|
| kiorex-workspace | main | `79ed5ce941d1` | 21 | even |
| clinics-management | main | `4091382ecf3e` | 4 | even (insurance CSV `[skip ci]`) |
| kiorly-pharmacy | main | `4f9d4f083184` | 1 | even (engines 0.17.0) |
| kiorly-lab | main | `91900f5da4cc` | 2 | even (engines 0.17.0) |
| kiorly-radiology | main | `2fdca8fad8cd` | 2 | even (engines 0.17.0, KVF ~1.14) |
| kiorly-dental | main | `fa7244069c9e` | 0 | even |
| kiorly (staff) | main | `a8b1bff2ef5c` | 0 | even |
| kiorex-platform | `fix/closure-v3-patientref-finops` | `005cd6282633` | 3 | ahead 4 of origin/main |
| kiorex-contracts | main | `591c1bb04499` | 0 | 1.81.0 insurance flags |
| kiorex-account | main | `a5c72c2542af` | 0 | even |

### Shared capability ownership (initial)

| Capability (programme) | Existing owner | Duplicate risk | v2 action |
|---|---|---|---|
| Insurance / RCM | E34 `insurance-core` / `insurance-rcm` / adapter SDK | HIGH if rebuilt | Integrate only |
| Provider onboarding | E09 composition + `_docs/onboarding/` | HIGH | Integrate only |
| Patient acquisition | ADR-110 / engines 0.16+ | HIGH | Integrate only |
| Kiorly Pay | platform `src/pay` + pay-contract | HIGH | Integrate only |
| Inventory / FEFO | `inventory-core` + Pharmacy domain | MEDIUM | Extend, don't fork |
| KPI reporting | KVF `reporting` | MEDIUM | Extend for FI metrics |
| Financial Intelligence / Action Center / AI Advisor | **Missing as dedicated modules** | N/A | Design shared read-model + rules; Wave 2 |
| MessagingHub | ADR-101 | HIGH | Never add product senders |
| Lab device gateway | `kiorly-lab` analyzers + gateway | LOW (Lab-owned) | Deepen Device Integration Control Center |
| Radiology DICOM/edge | `kiorly-radiology` edge-gateway | LOW | Deepen; no full PACS rewrite |

### Interim product posture (pre-scorecard; NOT final maturity)

| Product | Prior claim posture | Independent v2 note |
|---|---|---|
| Clinic | Live pilot DEPLOYED; CM/Nurse/Physio mostly FIXTURE_TESTED OFF | Depth + UX productivity still to re-measure; financial BI shallow |
| Pharmacy | World-class rows FIXTURE_TESTED; kx-test DEPLOYED | Forecasting previously noted as moving-average/mock AI — reassess depth |
| Laboratory | Strong LIS feature breadth in LAB_STATUS; **excluded from 74-row WC matrix** | Highest discovery priority; hardware SIMULATED |
| Dental | FIXTURE_TESTED; imaging adapter PARTIAL; counsel gates | Reassess chairside depth vs Dentally/Dentrix class |
| Radiology | FIXTURE/PROTOCOL_TESTED; local Orthanc; teleradiology SCOPE_RECORDED | Local source audit in progress (previously inaccessible) |
| Nurse | Edition of Clinic; field/offline FIXTURE_TESTED; device UNVERIFIED | Workforce optimization + EVV depth to reassess |

## Next actions (ordered)

1. Complete Radiology local source audit → `RADIOLOGY_PRODUCT_EXCELLENCE_REPORT.md` draft.
2. Complete Laboratory dedicated competitive audit → `LABORATORY_PRODUCT_EXCELLENCE_REPORT.md` + Lab rows in `VERTICAL_PRODUCT_GAP_ANALYSIS.json`.
3. Publish provisional `PRODUCT_MATURITY_SCORECARDS.json` with verified vs coverage split (no inherited scores).
4. Freeze Wave 1–2 P0 backlog that is safely executable without touching insurance/closure trees.
5. Implement first shared Financial Intelligence foundations (metric definitions + problem catalogue) without a second ledger.
6. Update `_docs/LLM_HANDOFF.md` §2/§7/§11/§12 when Wave 0 closes.

## Explicit non-goals this session

- Enabling any launch-locked flag.
- Real payer / PSP / analyzer / PACS production connectivity.
- Deploy to live Clinic or kx-test without founder ask.
- Rewriting E34 insurance code paths.
- Claiming L5 / world-class verified without measured evidence.

## Resume protocol

1. Read this file and `REPO_BASELINES.json`.
2. Check insurance + final-closure checkpoints for conflicts.
3. Prefer Lab P0 device/ops gaps and shared FI foundations over cosmetic vertical churn.
4. Every requirement record must carry SHA, path, test command, evidence label.
