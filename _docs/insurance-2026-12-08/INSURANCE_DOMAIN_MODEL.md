# Insurance Domain Model

## Logical entities (target)

Insurer, TPA, PBM, Financial payer, Government payer, Employer, Policy, Plan, Benefit package,
Member, Dependent, Insurance card, Provider network, Provider/branch contract, Service tariff,
Benefit limit, Eligibility result, Coverage determination, Pre-authorization (+ lines),
Claim (+ lines + attachments), Adjudication, Denial, Appeal, Remittance, Settlement,
Financial adjustment, Reimbursement request.

## Current persistence (Clinic)

- `PayerCompany` — often conflates insurer/TPA/payer (gap)
- `PayerPlan`, `PayerPlanServicePrice` (CM06)
- `PatientInsuranceMembership` (CM04)
- `ClaimBatch`, `ClaimLine`, remittance imports
- `ClaimDenialWork` (CM06)

## Shared pure model

`insurance-core`: Payer, Plan, PriceList, EligibilityRecord, Preauthorisation, InsuranceClaim, DenialSummary.
`insurance-rcm`: ReceivableRow, RemittanceLine, DenialWorkItem, FundingSplit.

## Rules

- Insurer ≠ administrator ≠ financial payer (may coincide commercially, must not be assumed in code)
- Effective dating on tariffs
- Verification provenance required for membership/eligibility display
- Market + tenant + org + branch scoping
