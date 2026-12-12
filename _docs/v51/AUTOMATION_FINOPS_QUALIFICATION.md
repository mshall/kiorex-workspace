# Automation FinOps qualification (V5.1 Part 34)

Evidence label: FIXTURE_TESTED (`automation-finops.ts`; runtime reserves before each costed step). In-memory ledger only.
- Atomic reservation: every applicable scope (tenant, product, workflow, agent, day, month) is checked and held in one synchronous step. Test: 50 concurrent reservations of 1,000 against a 10,000 hard cap succeed exactly 10 times.
- Settlement replaces the estimate with the actual; release returns a hold; alerts fire at a configured ratio; approved overage raises a cap explicitly.
- Statement separates estimated (open) from actual, and billable from non-billable (platform-defect retries are shown but not charged; `billable:false`).
- Deterministic work needs no model (`needsModel`).
- Prices are never hard-coded: see `AUTOMATION_PRICING_AND_ENTITLEMENT_MATRIX.json`.
A database implementation must perform the same check-and-hold as one conditional UPDATE per scope in a single transaction. Not built or load-tested. Actual cost per workflow and per AI interaction: NOT MEASURED (no real traffic).
