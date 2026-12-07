# Unit economics, acquisition/retention & FinOps (R04/R06)

**Uncertainty:** all prices below are **assumptions** for formula validation on synthetic fixtures. Not claimed vendor rates or LTV.

## Formulas

| Metric | Formula | Notes |
|---|---|---|
| SaaS MRR | Σ paid_org monthly recurring | Exclude one-time setup |
| Marketplace net | realized_fees − refunds − PSP_fees | Never use GMV as revenue |
| Contribution | realized_revenue − variable_cost | Label estimated vs actual |
| CAC | sales_time_cost + paid_acq + onboarding_minutes × fully_loaded_rate | Include founder time when known |
| Payback months | CAC / monthly_contribution | Require contribution > 0 |
| Support min / workflow | support_minutes / completed_core_workflows | Denominator = completed useful actions |
| Recovered slot revenue | completed_incremental_visits × net_per_visit | Baseline must be stated |

## Synthetic fixture (demo only)

See `unit-economics-fixture.json` in this folder. Expected contribution for sample month: **EGP 26,500**.

## Redaction

- No patient identifiers in cost dashboards.
- Cohorts < N=10 suppressed.
- Payment volume ≠ company revenue.

## Status

| Control | Status |
|---|---|
| Formula docs | BUILT |
| Synthetic reconcile test | FIXTURE_TESTED (this program) |
| Live FinOps dashboard | PARTIAL / OFF |
| Budget alerts live | MISSING (do not provision) |
