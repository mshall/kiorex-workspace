# E34 Insurance Gap Analysis

**Engine:** E34 Insurance and Claims  
**Readiness snapshot (registry):** build BUILT, tests FIXTURE_TESTED, activation BLOCKED, vendor BLOCKED, maturity ~41

## Existing (reuse)

| Area | Location | Level |
|------|----------|-------|
| Payer/plan registry, prices, eligibility, preauth, claims, remittance, denials | `platform/engines/insurance-core.ts` | L3 |
| Provider port fixture + FHIR R4 scaffold | `platform/engines/provider-insurance.ts` | L2–L3 fixture / L1 live |
| Legacy ClaimDesk | `platform/engines/claims.ts` | L2 (narrower FSM) |
| Clinic payers, batches, lines, remittance match | `apps/api/src/billing/claims.*` | L3 |
| Clinic CM04 memberships | patient-profile | L3 OFF flag |
| Clinic CM06 plans/denials/coverage | nurse insurance-v2 | L3 OFF launch-locked |
| Provider-host eligibility/claim | insurance-provider.service | L3 fixture |
| Contracts types + event | kiorex-contracts 1.56.0+ | L3 |

## Gaps closed this wave (shared)

- Adapter capability registry + routing rules
- Error normalisation vocabulary
- Operating mode transitions
- Curacel documentation-based fixture adapter
- Remittance confidence matching + duplicate detection (shared)
- Receivables ageing + RCM metric definitions
- Funding-split invariant helper
- Partner registry (discovery)

## Gaps remaining (P0/P1)

| Gap | Priority | Disposition |
|-----|----------|-------------|
| Distinct insurer vs TPA vs financial payer entities in persistence | P0 | Design in DOMAIN_MODEL; Clinic still conflates PayerCompany |
| Preauth CONSUMED / INFO_REQUIRED states in contracts | P1 | Blocked on additive contracts bump (1.56 pin test) |
| Extended eligibility operational statuses | P1 | Same |
| Semi-automated CSV/XLSX product UX all verticals | P0 | Open |
| Insurance Control Center UI | P1 | Open |
| Kiorex patient profile + marketplace filters | P0 | Open |
| Authenticated Curacel sandbox | P0 | EXTERNALLY_BLOCKED |
| Nextcare/MedNet/GlobeMed APIs | P0 | EXTERNALLY_BLOCKED |
| UHIA | P1 | EXTERNALLY_BLOCKED |
| OCR insurance card (approved provider) | P1 | Open / vendor gate |
| Cross-product 70-scenario E2E pack | P0 | Partial evidence only |
