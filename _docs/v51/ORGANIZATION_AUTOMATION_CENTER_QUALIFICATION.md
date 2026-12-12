# Organization Automation Center qualification (V5.1 Part 31, 153-155)

Evidence label: read model BUILT and FIXTURE_TESTED (`orgCenter` in `automation-studio.ts`). **No user interface**; UNVERIFIED as a product.
Delivers per organisation: active, waiting-approval, failed, unknown-outcome and completed counts, pending approvals with expiry, failures with reason, and the straight-through rate. The rate keeps failed and abandoned attempts in the denominator, excludes dry runs, and counts only completed runs that needed no approval (a mandatory clinical review is therefore never "zero-touch"). Tenant-scoped: another tenant's executions never appear.
Not delivered: time saved and financial impact (they need measured baselines; see `AUTOMATION_ROI_METHODOLOGY.md` from the back-office session), usage limits UI, pause/resume controls UI, multi-organisation portfolio view.
