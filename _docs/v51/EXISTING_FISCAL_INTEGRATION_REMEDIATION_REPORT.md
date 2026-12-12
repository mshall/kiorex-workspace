# Existing fiscal integration remediation report (V5.1 Part 17), 12 Dec 2026

Scope inspected: workspace (platform, docs, workflows), Clinic (`mshall/kiorly-clinic` working tree, tracked files only), and the other product folders present next to the workspace (Pharmacy, Lab, Radiology, Dental, Marketplace platform, Account, mobile, contracts, commerce kernel, pay contract). Method: pattern search for ETA, e-invoice, e-receipt, ZATCA/Fatoora/FTA, fiscal, tax-portal terms in tracked source, SQL, workflows and docs, then reading each hit.

## Findings
| # | Where | What it is | Class | Action |
|---|---|---|---|---|
| 1 | Clinic `FiscalDevice`, `FiscalDocument`, `FiscalSubmission`, `FiscalPosChain` models and 2026-11 migrations | Legacy tables from before ADR-011; no runtime code writes to them (guard tests `no-tax-authority`, `fd02-no-eta-outbound`); history kept | Historical records | **Preserved.** Not deleted. Read-only guard in the admin data explorer. |
| 2 | Clinic `FeatureFlag eta_receipts` (enabled) and `MarketFeatureFlag mff-eg-eta` (enabled), seeded by migration `20261116200000_tenant_feature_flags` | Seed rows saying "Egypt ETA e-receipt submissions" are ON. Nothing in `apps/` reads them. Misleading, not executable | Prohibited-looking data | **NOT changed here.** Turning them off is a data migration on the live pilot database; it needs a Clinic push to `main` and `kiorex` together. Handed to the coordinator as an open item. The shared flag gate now forces any such key OFF. |
| 3 | Clinic `apps/api/src/legal/legal-pack-content.ts` privacy notice | Says buyer names on large receipts may be sent to the Egyptian Tax Authority. Contradicts policy | Stale legal copy | **NOT changed.** Legal wording needs counsel (NH-024, already open). Not rewritten by an engineer. |
| 4 | Clinic `scripts/assert-single-visit-fee.mjs`, `integration-api-smoke.sh` | Dev assertions over the legacy tables | Historical tooling | Left (allow-listed in the Clinic guard). |
| 5 | Clinic DTO field `skipEtaEReceipt(Reason)` | Legacy name, no behaviour | Naming only | Left. |
| 6 | Workspace `_docs/v5/EGYPT_TAX_INTEGRATION_STATUS.md`, `EGYPT_MARKET_READINESS_MATRIX.md`, `INTEGRATION_ADAPTER_REGISTRY.json` (`eg-eta-einvoice`) | V5 documents treating an ETA adapter as DISCOVERED/PLANNED | Conflicting plan | **Superseded**; registry entry marked `PROHIBITED_BY_FOUNDER_POLICY`, "next steps" cancelled. |
| 7 | `_docs/payments/KIORLY_PAY_MANDATE.md` lines about ETA/ZATCA/FTA adapters and gaps G6/G20 | Founder mandate text of 3 Dec; already corrected by ADR-011 in the audit docs | Conflicting plan | Supersession note added at the top; original text kept for history. |
| 8 | `_docs/payments/EGYPT_TAX_DOCUMENT_SCOPE.md` | Research note on official ETA rules; says "nothing is built" | Reference | Kept as reference only. It informs customers' own advisers, not Kiorly engineering. |
| 9 | Marketing and public pages | Scanned `_marketing` and the V5 landing audit for claims of government approval or fiscal registration | Claims | None found; a CI check now blocks new ones. |
| 10 | Workflows (`.github/workflows`) | No tax host, tax job or schedule | Schedulers | None found; CI check added. |
| 11 | Credentials | No `ETA_*`, tax-portal or fiscal-key secret found in tracked config, CDK source or env examples. A secret already held in a cloud account would not appear in the repository | Credentials | None in code. **UNVERIFIED** for cloud secret stores; checking them needs an authorised cloud session. |
| 12 | AI agents and tools | No agent or playbook names a tax submission | AI tools | Guard added so none can. |

## Not done, and why
Egress rules at the network level (no cloud change allowed), the two Clinic items (2 and 3), and any rewording of legal text. No external credential was touched or revoked.

## Regression tests added
`tax-boundary.test.ts` (15 rules, wiring into Autopilot, agents, hub, flags, credentials), `tax-boundary-fitness.test.ts` (workflows, registries, engines, siblings, copy). Machine-readable results: `PROVIDER_TAX_PROHIBITION_TEST_RESULTS.json`.
