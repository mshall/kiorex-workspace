# Residual Platform Risk Register — Final Product Depth

**Date:** 2026-12-08  
**Complements:** `_docs/risk-mitigation-2026-12-07/` (R01–R12 remain binding)

| ID | Risk | Severity | Status | Mitigation / note |
|---|---|---|---|---|
| FPD-R01 | Stale gap lists claim missing handlers that already exist (G-P0-01/02/03) | P1 | MITIGATING | Reclassified in registry; regenerate traceability matrices |
| FPD-R02 | Competing maturity scorecards across programmes | P0 | MITIGATING | FPD scorecards are launch SoT; WC/Phase0/Pay historical |
| FPD-R03 | Dirty concurrent trees (workspace/platform) cause overwrite | P0 | OPEN | Protect dirty files; FPD commits only its folder + handoff |
| FPD-R04 | Gate D open — financial integrity not release-closed | P0 | OPEN | External PSP + counsel |
| FPD-R05 | Gate F unmeasured RTO/RPO claims | P0 | OPEN | Isolated restore drills required |
| FPD-R06 | Gate G clinical/regulatory | P0 | OPEN | External |
| FPD-R07 | Data residency EG production PHI | P0 | OPEN | Government permission gate |
| FPD-R08 | FI metrics mistaken for statutory accounts | P0 | OPEN | Label incompleteness; no net-profit claims |
| FPD-R09 | Automation recommendations counted as savings | P1 | OPEN | Catalogue outcomeMeasurement = actuals only |
| FPD-R10 | Device “compatible” claimed from protocol alone | P0 | OPEN | Registry levels enforced |
| FPD-R11 | Acquisition redeem ≠ clinical access regression | P0 | MONITOR | Round 4 recipientBind; flags OFF |
| FPD-R12 | AI budget double-count / reservation leak | P0 | MONITOR | Round 4 settle/release; re-verify on RC |
| FPD-R13 | Dr Ahmed Shall live data / S3 wipe via seed | P0 | CONTROLS | Incremental seed; RETAIN bucket; merge not delete |
| FPD-R14 | Surgical enablement without SF gates | P0 | CONTROLS | Flags OFF; eng freeze |
| FPD-R15 | Lab omitted from historical WC matrix → false readiness | P1 | MITIGATING | Dedicated Lab audit in WC v2; FPD Lab scorecard seed |
| FPD-R16 | xp-222 historical pass used as RC evidence | P0 | OPEN | Re-run at immutable RC SHAs |
| FPD-R17 | Human UX fabricated | P0 | CONTROLS | Pack may be prepared; results pending until participants |
| FPD-R18 | Platform local behind origin during FPD | P1 | OPEN | Sync only after protecting dirty AGENTS.md |
