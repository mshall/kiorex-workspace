# V5 checkpoint: Clinic and Nurse workstream (12 Dec 2026)

- Wave 0 done for Part 4 and Part 9 (see the two vertical reports in the parent folder).
- Built and unit-tested (not wired): `recall-queue.ts`, `replacement-candidates.ts` in `mshall/kiorly-clinic` PR 133.
- Next, in order: wire replacement ranking into the home-visit assignment path with a credential-validity check; add the approved-follow-up queue to a clinic service; per-doctor profitability; dispatch view.
- Kept separate from `V5_EXECUTION_CHECKPOINT.md` to avoid merge conflicts with sibling workstreams; the lead can fold it in.

## 12 Dec 2026 (evening)
- kiorly-clinic PRs 138, 141, 147 merged; main `6a05b45`, kiorex identical. Engines 0.25.0, contracts 1.85.0 vendored.
- Built behind OFF flags: replacement suggestions and payroll draft routes. Evidence: NURSE_ASSIGNMENT_AND_ROUTE_EVALUATION.json.
- Next: integration tests for the two routes, qualityMonitor credential-expiry findings, recall queue into a service, per-doctor profitability, dispatch view, EVV flow, route optimiser.

## Pharmacy tenancy exception (12 Dec 2026)
The founder approved on 12 Dec 2026 registering DispensingEntitlement, DispensingEntitlementLine, EntitlementReservation and EntitlementJournal as GLOBAL (cross-pharmacy ledger, no PHI). The tenancy test on main already carries them. A security review before production is still recommended (NEEDS_HUMAN).
