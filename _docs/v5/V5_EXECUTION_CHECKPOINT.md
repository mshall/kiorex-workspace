# V5 execution checkpoint

Shared by the V5 sessions. Append your own section; rebase before editing. Keep claims to what the evidence says (BUILT, FIXTURE_TESTED, DEPLOYED, UNVERIFIED).

## Surgical, Medical Travel and Business Autopilot (session v5-surg-travel-auto), 12 Dec 2026
- **Done:** Autopilot framework `platform/engines/autopilot.ts` + `platform/test/autopilot.test.ts` (9 tests pass; `fi-action-center` tests unchanged and pass). Playbook contract published for the other sessions: see `BUSINESS_AUTOPILOT_ARCHITECTURE.md` and `DOMAIN_ACTION_PLAYBOOK_REGISTRY.json` (66 planned domain playbooks, 11 with an existing detector, 0 registered, 0 adapters).
- **Wave 0 reconciliation:** `SURGICAL_ORCHESTRATION_EXCELLENCE_REPORT.md`, `MEDICAL_TRAVEL_EXCELLENCE_REPORT.md`, `ACTION_EXECUTION_ADOPTION_MATRIX.json`.
- **For other sessions:** register a domain playbook by following `howToRegister` in the registry JSON; do not add a second action state machine; clinical risk class stays at A2.
- **Not done:** HTTP API, screens, persistence for approval timestamps and standing policies, Postgres idempotency store, real adapters, quotation-rejection route, fee split, multicurrency checks.
- **Gates closed:** surgical and travel flags OFF; no production flags touched.

## Experience, evaluation harness, competitors, pilot, final assembly (session v5-experience), 12 Dec 2026
- **Done:** `CURRENT_COMPETITOR_ANALYSIS.md`, `PATIENT_EXPERIENCE_DEPTH_REPORT.md` (code survey only), `LANDING_CLAIM_HONESTY_AUDIT.md`, `PILOT_QUALIFICATION_AND_MEASUREMENT_PLAN.md`, `SYNTHETIC_WORKLOAD_MANIFEST.json` (not run; no thresholds set), shared harness `qualification/v5/eval.mjs` (8 tests pass), `PRODUCT_COMPETITIVE_MATURITY_SCORECARDS.json` (no numeric score), first `FINAL_GO_NO_GO_MATRIX.md` and `V5_FINAL_EXECUTIVE_READINESS_REPORT.md`. Details: `checkpoint/experience.md`.
- **For other sessions:** score your detectors with `qualification/v5/eval.mjs`; register your own thresholds with `preregister()` before the first held-out run; optimisers use `checkAssignment()` (ineligible assignment is a violation, not a cost).
- **Not done:** behaviour journeys for patient features on the test site, a rendered Arabic/RTL label check, the final matrix from sibling evidence.
- **Gates closed:** no flags touched; no production touched.

### Update 12 Dec 2026 (later)
- Merged: workspace PR 50 (Autopilot + evidence), PR 62 (owned-task adapter `platform/engines/autopilot-adapters.ts`, end-to-end execute/measure/verify/compensate test, fix: compensation is authorised before the effect is undone); marketplace PR 83 (surgical quotation decline test), PR 84 (pure multicurrency rules `medical-travel.currency.ts`).
- Adapters: 1 reusable factory BUILT and FIXTURE_TESTED (engine level). Registered domain playbooks: still 0; no product wires the adapter yet (needs a product task port).
- Not wired / not deployed: multicurrency rules are not used by package or quotation services (no schema change). Nothing deployed to kx-test from this session.
