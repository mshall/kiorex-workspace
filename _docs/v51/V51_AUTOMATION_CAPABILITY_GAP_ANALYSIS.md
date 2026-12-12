# V5.1 automation capability gap analysis (runtime scope)

Classification terms from Part 19. "Engine" = pure TypeScript in `platform/engines`, fixture-tested. Nothing here is deployed or wired to a product yet.

| Requirement (Part) | Class | What remains |
|---|---|---|
| A0-A5 and R0-R4 policy (29-31) | IMPLEMENTED_UNVERIFIED (engine tested) | product policies must adopt tiers; no playbook was raised |
| Domain action registry (52) | PARTIAL: 66 planned, 0 handlers | each product registers typed handlers with schemas |
| Durable runtime (23-27) | IMPLEMENTED_UNVERIFIED | DB-backed `ExecutionStore`, scheduler process, outbox/inbox wiring, run on AWS test |
| Version pinning, approval, loops, budgets, kill switches | IMPLEMENTED_UNVERIFIED | same |
| Unknown-outcome reconciliation (26) | PARTIAL | each external handler needs `reconcile` |
| Automation Studio (50-56) | PARTIAL: lifecycle and template rules only | builder UI, execution history UI, Arabic/English, per-product templates |
| Process mining (57-62) | PARTIAL: algorithms only | real event feed, calibration, UI |
| Exception Management (63-68) | PARTIAL: engine only | detector feeds, UI, persistence, BAC link in products |
| Digital workforce (99-105) | PARTIAL: gateway and registry rules | all 16 roles are DRAFT; need typed tools and independent evaluation sets |
| Self-healing (106-110) | PARTIAL: plans and verification | executors per integration, real reconnect/replay |
| Org and Platform Automation Centers (153-159) | PARTIAL: read models | UI, time saved/financial impact (needs measured baselines) |
| Template catalogue (160-163) | PARTIAL: 1 fixture-tested exemplar, 66 candidates | product handlers turn candidates into templates |
| FinOps (165-170) | PARTIAL: ledger | DB atomic implementation, billing integration, real cost measurement |
| Third-party marketplace (164, P2) | MISSING by design | not started |
