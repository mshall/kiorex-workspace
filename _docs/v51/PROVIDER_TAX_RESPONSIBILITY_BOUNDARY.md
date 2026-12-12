# Provider tax responsibility boundary (V5.1 Part 3), 12 Dec 2026

Status: **ENFORCED in the shared platform layer; products already carry their own guards (ADR-011).** Evidence labels used below: BUILT, FIXTURE_TESTED, PREEXISTING (existed before this change, not re-run), PARTIAL, NOT_DONE.

## The rule
Each healthcare provider files, signs and pays its own taxes outside Kiorly. Kiorly provides records, configurable tax lines, reports, exports, and a place to note a reference the provider obtained elsewhere. A customer's use of Kiorly does not transfer any statutory duty to Kiorly. Provider tax submission is **PROHIBITED_BY_FOUNDER_POLICY**. It is not a feature waiting for credentials, a flag, a tier or a market decision.

## What is prohibited (never built, never switched on)
E-invoice and e-receipt submission; tax return, declaration and VAT return filing; tax payment; tax-portal login or RPA; fiscal signing and e-seal use; acting as tax representative; communicating with a tax authority in a provider's name; minting fiscal approval references; accepting legal tax declarations; storing provider tax-portal credentials or fiscal keys. These apply to human-approved, policy-driven and AI-driven paths alike.

## What stays available
Internal commercial invoices, customer payment receipts, configurable VAT lines and rounding, tax summaries, accounting exports (CSV, Excel, JSON, PDF), the Accountant role, effective-dated tax configuration, and recording an external fiscal reference (a note, not a submission). Document classes are distinct: internal commercial invoice, customer payment receipt, tax calculation summary, accounting export, externally issued fiscal invoice, externally issued fiscal receipt, provider-recorded submission evidence. An internal document never shows a fiscal status. Required notice (EN and AR) lives in `platform/engines/tax-boundary.ts` (`INTERNAL_DOCUMENT_NOTICE`).

## Where it is enforced (defence in depth)
| Level | Mechanism | Label |
|---|---|---|
| Shared guard | `platform/engines/tax-boundary.ts`: 15 prohibited capabilities, `assertNotProhibited(channel, ...values)` (no override parameter), misleading-claim detector, document classes | BUILT, FIXTURE_TESTED |
| Autopilot / action registry | `validatePlaybook` rejects a prohibited id, trigger, adapter, recommended action or permission at every level (code `TAX_BOUNDARY`); approval does not unlock it | FIXTURE_TESTED |
| Agent tools | `AgentRegistry.register` refuses prohibited ids, purposes and `tools[]` | FIXTURE_TESTED |
| Integration adapters | `advance()` returns `PROHIBITED_BY_FOUNDER_POLICY` for a tax-authority adapter; the V5 registry entry `eg-eta-einvoice` is retired | FIXTURE_TESTED |
| Feature flags | `evaluate()` returns OFF for a prohibited key whatever the snapshot, market or org says | FIXTURE_TESTED |
| Credentials | `assertNotCustomerCredential` refuses tax-portal and fiscal-key credential kinds | FIXTURE_TESTED |
| CI architecture fitness | `platform/test/tax-boundary-fitness.test.ts`: workflows, registries, engines, sibling products, marketing copy; plus existing R10 | FIXTURE_TESTED |
| Product guard tests | Clinic `no-tax-authority.node.test.ts` and `fd02-no-eta-outbound.node.test.ts`; Pharmacy `no-tax-authority.node.test.ts` | PREEXISTING (not re-run here) |
| Workflow Studio action catalogue | must call `assertNotProhibited("WORKFLOW_NODE", ...)` when built (V5.1 runtime session) | PARTIAL, handed over |
| Infrastructure egress deny | not done: no egress rule was changed (no cloud change is allowed from this task) | NOT_DONE |

## Conflicts found and resolved in this change
V5 `EGYPT_TAX_INTEGRATION_STATUS.md` (left an ETA integrator path open), `EGYPT_MARKET_READINESS_MATRIX.md` and `INTEGRATION_ADAPTER_REGISTRY.json` (ETA adapter "DISCOVERED") are superseded and marked PROHIBITED_BY_FOUNDER_POLICY. `KIORLY_PAY_MANDATE.md` ETA/ZATCA/FTA adapter lines carry a supersession note. See `EXISTING_FISCAL_INTEGRATION_REMEDIATION_REPORT.md`.

## Legal and commercial activation blocker (Part 14)
Whether a software-only, export-based model satisfies local rules in each market before commercial release is a counsel question. If a market requires the software vendor to transmit invoices, the answer is a blocker for founder review, not a silent exception. Open: counsel review for Egypt, Saudi Arabia and UAE.

## Decision recorded
Provider tax boundary enforcement: **PASS** for the shared layer on the tested paths. Provider tax submission: **PROHIBITED_BY_FOUNDER_POLICY**.
