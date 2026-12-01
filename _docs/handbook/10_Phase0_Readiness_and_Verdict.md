# Phase 0 readiness and verdict

*Handbook 10 of 12. Status as of Phase 0 update 16, 1 Dec 2026. Source files, owned by the Phase 0 sessions: `../phase0/` (`FINAL_READINESS_REPORT.md`, `FINAL_ENGINE_SCORES.md`, `GATE_F_LOCAL_RESULTS.md`, `REGULATORY_READINESS_MATRIX.md`, `TEST_EVIDENCE.md`, `EXECUTION_CHECKPOINT.md`). If a Phase 0 file is newer than this page, the Phase 0 file wins; re-run the PDF build after it changes.*

## Verdict

> **NO-GO for an unconditional Phase 0 baseline.** Gates F (operational) and G (regulatory) are not passed.
> **CONDITIONAL GO only for continuing the existing Egypt pilot as it stands, with the restricted features kept disabled.**

No engine is marked complete. Scores are 0 to 100 maturity estimates, not launch decisions: 50 engines, **21 TESTED** (local, synthetic data) and 29 carried-over wave-0 ESTIMATES; mean score about 69.9 (about 66.0 for the tested engines).

## Gates

| Gate | Question | Result |
|---|---|---|
| A Architecture | Registry, fitness rules, tenancy | **Pass** at the level evidenced (platform suite 42 of 42) |
| B Functional | End-to-end behaviour | Not re-run this wave (historical e2e only) |
| C Security | Controls and assurance | **Partial**: fixes shipped, no new scans, pentest historical |
| D Financial integrity | Pay and ledger, licensed arrangement | **Fail**: ledger tests pass, licensed arrangement unconfirmed |
| E Clinical safety | Safety review | Not re-assessed |
| F Operational | Real-environment restore, rollback, launch load, failover | **Not passed**: local evidence only; rollback unproven |
| G Regulatory | No unsupported claims; restricted features off | **Technical side met, not passed**: every legal, regulator and clinical item is an owner action |

## Gate F evidence (local, synthetic)

```mermaid
xychart-beta
  title "Pharmacy API read, P95 latency (ms), one process, one laptop"
  x-axis ["100 users", "1,000 users"]
  y-axis "P95 ms" 0 --> 700
  bar [84, 660]
```

| Measure | Result |
|---|---|
| 100 virtual users | 1,558 req/s, P95 84 ms, 0.00% failed: meets the 300 ms target |
| 1,000 virtual users | 2,564 req/s, P95 660 ms, **31.4% failed** (connection level): fails |
| Idempotent postings under 5x duplicate submissions, 100 to 10,000 organisations | **0 duplicates** |
| Restore of a 14 MB database | 4.93 s; says nothing about production RTO or RPO |
| Migration rollback by restore | 5.3 s |

Not measured: Clinic API, search P95, real-environment restore, multi-service consistency, object storage restore, failover, availability.

## What Phase 0 changed

- Governance suite repaired (24 of 24) and extended (42 of 42); reference inbox, dead-letter and replay contract; structural tenancy guard on three schemas.
- Security fixes: AES-GCM auth tag length, non-root containers, pinned Actions, opt-in database TLS.
- New features, additive and gated: Pharmacy PO approval tiers and three-way match, Lab bank reconciliation, Lab SLO endpoint, Pharmacy inbox service.
- Shared package `@kiorex/engines` (ADR-099).
- Deployments on 1 Dec: live Clinic at `aa197ff5`; kx-test host release; DB dumps taken first.

## Timeline

```mermaid
gantt
  title Programme timeline to date (Nov to Dec 2026)
  dateFormat YYYY-MM-DD
  axisFormat %d %b
  section Build
  Workspace, contracts, Clinic, Pharmacy, Lab :2026-11-19, 6d
  Growth engine, Pay, commissions, pentest :2026-11-20, 6d
  section Environments
  Clinic first AWS deploys :milestone, 2026-11-24, 1d
  kx-test infrastructure applied :milestone, 2026-11-27, 1d
  kx-test releases :2026-11-27, 5d
  section Engines
  Lab, eRx, identity, provider configs :2026-11-30, 2d
  Radiology, Dental completion :2026-12-01, 1d
  section Phase 0
  Wave 0 baseline and governance suite :2026-11-30, 1d
  Gate F drills and final scores :2026-12-01, 1d
```

## Blockers

| Blocker | Severity | Owner | Blocks launch? |
|---|---|---|---|
| No real-environment restore, rollback, scaled load or failover; RTO and RPO not demonstrated | High | SRE, founder approval for kx-test | Yes |
| Every legal, regulator and clinical row open; eRx validity, commissions and funds flow, controlled drugs | High | Counsel | Yes, for those features |
| Pilot gate rollout and Passport MFA switch | High | Founder | Yes, for the pilot gate |
| Real PSP, SMS and WhatsApp providers (FD-04) | High | Founder | Yes, for money and messaging |
| Remaining reference engines not adopted in products | Medium | Engineering | No |
| No AI agent registry or evaluation harness | Medium | Engineering | Only if AI is enabled |
| Duplicated money, outbox, audit and flag code (G-01 to G-08) | Medium | Engineering | No |
| `WhatsAppContactWindow` phone rows without a tenant column | Low to medium | Clinic | No |
