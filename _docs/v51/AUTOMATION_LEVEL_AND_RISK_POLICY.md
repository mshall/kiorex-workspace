# Automation level and risk policy (V5.1 Parts 29-31)

Implemented in `platform/engines/automation-policy.ts`; reconciled with V5.0 (`autopilot.ts`), whose A0-A4 identifiers and `RiskClass` are unchanged.

| Level | Authority |
|---|---|
| A0 observe | humans execute |
| A1 recommend | suggest |
| A2 prepare | draft / proposed transaction |
| A3 approval-based | execute after a specific approval |
| A4 policy-driven | narrow, low-risk, reversible, with an expiring standing policy |
| A5 closed-loop | operational maturity: executes with exactly its declared underlying A3 or A4 authority, monitors, recovers, verifies. `authorityOf("A5")` throws without an underlying A3/A4 |

| Tier | V5.0 risk class | Highest authority |
|---|---|---|
| R0 read-only | (none) | A4 |
| R1 low-risk routine | LOW_REVERSIBLE | A4 |
| R2 material operational | MEDIUM | A3 |
| R3 financially consequential | FINANCIAL_COMMITMENT | A3 |
| R4 clinical, identity, regulated | CLINICAL, IDENTITY, REGULATED | A3 (approval-based); a `clinical:true` action A2 |

Rules enforced and tested: a customer-configured tier can raise but never lower the mandatory tier (`effectiveTier`); actions whose id matches a mandatory-human pattern (diagnosis, prescribing, clinical signing, surgical readiness, privilege approval, identity merge, financial correction, purchase commitment, disbursement, access grant) must be R4; every R2+ action needs approval and a compensation; every write needs idempotency; no existing playbook was migrated to a higher level (all 66 V5.0 planned playbooks validate unchanged against the new registry).
