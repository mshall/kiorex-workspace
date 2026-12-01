# Phase 0 final readiness report (30 Nov 2026; re-issued after the Gate F and G work)

> **Re-issue:** verdict unchanged, with better evidence. See `GATE_F_LOCAL_RESULTS.md` (restore, rollback, DB-tier load: real, local, synthetic) and `REGULATORY_READINESS_MATRIX.md` (Egypt detailed; Saudi, UAE named for counsel). Gate F: DB tier, API at 100 users (P95 84 ms, 0% failed) and Clinic/Lab migration+restore measured locally; 1,000 users on one process fails (31% connection errors); **not passed** (no real-environment restore, no scaled load). Gate G: technical side met, **not passed** (all legal, regulator and clinical items outstanding).

## Verdict: **NO-GO** for an unconditional Phase 0 baseline. **CONDITIONAL GO only for continuing the existing Egypt pilot as it stands, with the features below kept disabled.**
Reason: Gates F and G fail and nothing in this wave contradicts that. Per the brief, no unconditional GO while any gate fails.

## A. Initial state
Counts by status (estimates, see MATURITY_MATRIX): mature 11, enhancement 24, partial 12, duplicated 4, foundation 2, blocked 1, missing 1. Scores are assessor estimates; test-backed items are listed in TEST_EVIDENCE.md.

## B. Work completed
Platform governance suite repaired (24/24) and extended to 42/42; reference inbox/DLQ/replay contract; structural tenant-isolation guard on 3 schemas; Home Care PoC and mock-country proof; full re-run of the shared-package suites (about 1,100 tests, all green); Phase 0 docs, inventory, gap analysis, checkpoint.

## C. Per-engine table
See `engine-inventory.json` and `MATURITY_MATRIX.md`. Final status changed only where a test now backs it: E46 stays ENHANCEMENT_REQUIRED (reference contract exists, no adopter); E03 stays ENHANCEMENT_REQUIRED (structural only); E05 stays MATURE with 42 tests. Final scores are **not** issued: no engine meets the "tests exercise the engine in its product" bar this wave.

## D. Extensibility proof (real files)
| Axis | Evidence | Verdict |
|---|---|---|
| Sixth vertical | `platform/poc/home-care.ts`, `test/extensibility.test.ts` | Proven at manifest + domain-logic level only |
| Country | manifest `countries`, `test/extensibility.test.ts`; Clinic market wizard (e2e 38 ZY, earlier) | Proven for availability gating; tax pack/terminology not shown |
| Payment provider | `kiorex-pay-contract/src/psp-vendors` (Paymob, Fawry) | Pattern exists; duplicated in 4 repos (G-01); no new mock added |
| Notification provider, AI model adapter, AI agent | not built | Open |
| Clinical order type, fulfilment strategy | Radiology referral (contracts 1.19.0), Dental and Radiology verticals | Existing evidence, not re-run |

## E. Blockers
| Blocker | Severity | Owner | Launch-blocking | Workaround |
|---|---|---|---|---|
| Restore and rollback proven only on a local DB; no API-level launch-capacity test; RTO/RPO not demonstrated (Gate F) | High | SRE/founder approval to run against kx-test | Yes | local drills in GATE_F_LOCAL_RESULTS.md |
| Regulatory matrix written but every legal/regulator/clinical row is open; eRx legal validity, commissions/funds flow, controlled drugs need counsel (Gate G, D) | High | Counsel | Yes for those features | keep disabled |
| Dr Ahmed gate rollout, Passport MFA switch | High | Founder | Yes for the pilot gate | none |
| Real PSP/SMS/WhatsApp providers (FD-04) | High | Founder | Yes for money/messaging | mocks; never simulate success |
| No product adopts the inbox/DLQ/replay contract; Lab only has a DLQ | Medium | engineering | No | retries exist per product |
| No AI agent registry/evaluation harness | Medium | engineering | Only if any AI is enabled | clinical AI forced disabled |
| Duplicated money/outbox/audit/flag code (G-01..G-08) | Medium | engineering | No | byte-identity tests first |
| WhatsAppContactWindow phone rows without tenant column | Low-Medium | Clinic | No | review |

## F. Gates
A architecture: pass at the level evidenced (registry, fitness). B functional: not re-run (historical e2e only). C security: partial; pentest report is historical, no new scans. D financial integrity: pay/ledger unit tests pass; licensed arrangement unconfirmed: fail. E clinical safety: not re-assessed. F operational: **partial evidence, not passed** (local restore/rollback/DB load recorded; API load, real-environment restore, RTO/RPO unproven). G regulatory: **matrix written, not passed** (restricted capabilities disabled; every legal/regulatory/clinical item is an open owner action).

## Disabled features to keep off
Controlled-drug eRx, eRx marketed as legally valid/integrated, commission and revenue sharing, real payouts, clinical AI, Home Care PoC, dental/radiology flags, whatsapp AI receptionist, any real PSP until licensed arrangements are confirmed.

## Not done (wave 1-8 items deliberately left, with reason)
Waves 1 to 5 engine-by-engine verification and consolidation, load tests at all tiers, restore drill, diagrams (docs session owns them), regulatory matrix, threat model, mock payment/notification/AI adapters, Clinic and Pharmacy/Lab suites re-run. Left because each needs either infrastructure approval, counsel, or a separate multi-day change; none was faked.

## Per-engine scores

Issued 1 Dec 2026 in `FINAL_ENGINE_SCORES.md`: 50 engines, mean 67.9; 9 engines TESTED this programme (local, synthetic), 41 carried over as wave-0 ESTIMATES. No engine is marked complete and the verdict above is unchanged.
