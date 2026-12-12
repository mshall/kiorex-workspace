# V5 checkpoint: Pharmacy and Dental workstream (12 Dec 2026)

- Wave 0 done for Part 5 and Part 8: `PHARMACY_VERTICAL_EXCELLENCE_REPORT.md`, `DENTAL_VERTICAL_EXCELLENCE_REPORT.md` (source-sampled, labelled as such).
- Built and unit-tested (not yet wired to screens or the Autopilot): Pharmacy `modules/profit-center` (PR `mshall/kiorly-pharmacy#18`: quote comparison, SKU profitability endpoint, lost-sales estimate, redistribution proposals, duplicate invoices); Dental `economics.ts` (PR `mshall/kiorly-dental#20`).
- Pharmacy and Dental detectors are not registered in `DOMAIN_ACTION_PLAYBOOK_REGISTRY.json` yet: wait for real adapters per `BUSINESS_AUTOPILOT_ARCHITECTURE.md`.
- Gates closed: no flags changed, no deploys outside the existing Deploy to kx-test workflows.
- Kept separate from `V5_EXECUTION_CHECKPOINT.md` to avoid merge conflicts.

## Update, 12 Dec 2026 (later)
- Merged and deployed to kx-test (workflow success): pharmacy PR 18, PR 19; dental PRs 20, 21, 22.
- Part 32 files added: PHARMACY_INVENTORY_INTEGRITY_RESULTS.json, PHARMACY_FORECASTING_EVALUATION.json, PHARMACY_PROCUREMENT_QUALIFICATION.md, PHARMACY_SKU_PROFITABILITY_QUALIFICATION.md, DENTAL_SPECIALTY_WORKFLOW_MATRIX.json, DENTAL_STERILIZATION_QUALIFICATION.md, DENTAL_TREATMENT_PROFITABILITY_REPORT.md. Files with no measured result say so.
- Still open: stockout events migration, wiring of quote/invoice/transfer cores, dental economics route, dental material reorder, DB-seeded profitability test.
