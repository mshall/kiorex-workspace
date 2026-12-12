# Kiorly Digital Trust and Closed-Loop Medication Journey (programme folder)

Founder mandate of 12 Dec 2026 ("Enterprise Digital Prescription, Digital Trust and Closed-Loop Medication Journey", 23 parts, sections 1 to 56). Egypt first; Saudi Arabia and UAE supported architecturally. One brand: **Kiorly** and **Kiorly for Business**. New components never carry Kiorex names; legacy identifiers (`@kiorex/*`, `kxrx2`, repo folder names) stay only as documented, removable migration debt.

Lead session: "e-Prescription / Digital Trust programme". This folder is the programme's living record. It extends, and does not replace, `../ERX_STATUS.md` (29 Nov 2026 gap analysis, partly superseded: see matrix section 0) and `../ERX_SIGNING_RUNBOOK.md`.

| File | What |
|---|---|
| `01_IMPLEMENTATION_MATRIX.md` | Spec section 3 audit: every capability classified, with repo, files, gaps, change required, acceptance criteria and work package |
| `02_BACKLOG_AND_WORK_PACKAGES.md` | Backlog turned into 11 file-disjoint work packages, order, interfaces between them, status |
| `03_EXTERNAL_DEPENDENCY_REGISTER.md` | Living register of everything only a human, vendor, regulator, counsel or clinician can supply |
| `05_DOCUMENTATION_INDEX.md` | Spec section 53 documents and section 54 partner packages: where each lives and its status |
| `architecture/`, `partners/`, `runbooks/`, `guides/` | WP10: diagrams, ERD, API index; provider comparison and seven partner packages (drafts, nobody contacted); readiness, deployment, operations, incident and recovery runbooks; onboarding, sandbox and activation guides |
| `06_WP11_SCENARIO_RESULTS.md` | WP11: the 40 mandatory scenarios (section 49), test per scenario, result, gaps |
| `04_RELEASE_GATES_AND_ROLLOUT.md` | Gates A to F (section 50), Egypt phases 1 to 6 (section 51), operating modes A to E (section 29), regulatory launch matrix (section 56) |
| `05_SCENARIO_MAP.md` | WP11: the 40 mandatory end-to-end scenarios (section 49), status and proof location for each; source `platform/test/erx-scenario-map.json` |

## Evidence labels (used everywhere in this folder)

Seven separate states, never merged (section 56): **implemented**, **tested**, **clinically validated**, **legally reviewed**, **regulatorily eligible**, **externally integrated**, **production enabled**. Day-to-day labels: **BUILT**, **FIXTURE_TESTED**, **SIMULATED**, **OFF**, **UNVERIFIED**, **NEEDS_HUMAN**.

Nothing in this programme is legally approved. A server signature, a QR code, a hash and a stamp are not a legally recognised personal electronic signature. Production, real keys, real PHI and real government endpoints are out of scope; flags stay OFF until a per-org gate.

## Standing rules for every work package

No deploy except through existing workflows to kx-test; no real credentials or PHI; providers stay mock until a verified sandbox or contract; additive migrations only; fail closed on unknown policy; AI never signs, prescribes, substitutes or dispenses; fetch and rebase before pushing, never force-push; Clinic changes go to **both** `main` and `kiorex` (a push to `main` deploys the live pilot: use `[skip ci]` unless a deploy is intended); public repos (workspace, kiorly-dental, kiorly-clinic) never receive vendor assets, secrets or security findings.
