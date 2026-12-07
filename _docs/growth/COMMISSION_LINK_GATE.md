# Pharmacy / Lab / Nurse commission link gate (founder 7 Dec 2026)

## Founder intent

Make the link **active for provider testing and sales conversations immediately**.

## World-class split (recorded)

| Mode | Meaning | Status |
|---|---|---|
| **REPORTING_ACTIVE** | `GrowthProductDecision` and attribution facts are visible to partner products / ops for testing | **Approved now** |
| **SETTLEMENT** | Platform creates a payable commission / charge | **Gated** |

Settlement gate prerequisites (all required):

1. Explicit rate, basis, and start date (finance) — never invent  
2. Provider terms covering commission  
3. Counsel / funds-flow where money moves (ties to Gate D)  
4. Two-admin ACTIVE attribution/money policy where required  

Until settlement prerequisites exist, code must keep `commissionLink` settlement **INERT** (no charge), while reporting may be shown to providers for testing.
