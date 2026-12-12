# V5 checkpoint: Pharmacy and Dental workstream (12 Dec 2026)

- Wave 0 done for Part 5 and Part 8: `PHARMACY_VERTICAL_EXCELLENCE_REPORT.md`, `DENTAL_VERTICAL_EXCELLENCE_REPORT.md` (source-sampled, labelled as such).
- Built and unit-tested (not yet wired to screens or the Autopilot): Pharmacy `modules/profit-center` (PR `mshall/kiorly-pharmacy#18`: quote comparison, SKU profitability endpoint, lost-sales estimate, redistribution proposals, duplicate invoices); Dental `economics.ts` (PR `mshall/kiorly-dental#20`).
- Pharmacy and Dental detectors are not registered in `DOMAIN_ACTION_PLAYBOOK_REGISTRY.json` yet: wait for real adapters per `BUSINESS_AUTOPILOT_ARCHITECTURE.md`.
- Gates closed: no flags changed, no deploys outside the existing Deploy to kx-test workflows.
- Kept separate from `V5_EXECUTION_CHECKPOINT.md` to avoid merge conflicts.
