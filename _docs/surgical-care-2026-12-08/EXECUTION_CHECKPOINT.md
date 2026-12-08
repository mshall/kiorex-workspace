# Surgical Care & Medical Travel — EXECUTION_CHECKPOINT

**Date:** 2026-12-08 (Waves 0–8 close-out + residual engineering)  
**Programme folder:** `_docs/surgical-care-2026-12-08/`  
**Ownership:** Kiorex product domain + `@kiorex/engines` **0.19.2** (not a new logical engine number)

## Wave status

| Wave | Status | Evidence |
|------|--------|----------|
| 0 Discovery | DONE | Audit + competitive matrix |
| 1 Shared foundation | DONE FIXTURE_TESTED | engines surgical-* ; tests **13/13** |
| 2 Marketplace | DONE BUILT OFF | Catalogue publish/list, Services card, `/surgical-care` UI |
| 3 Case management | DONE BUILT OFF | Workspace, assessment, consent, readiness, quotes, second opinion, interpreter |
| 4 Scheduling & travel | DONE MANUAL | Travel APIs + hold expire/confirm/extend; live APIs EXTERNALLY_BLOCKED |
| 5 Financial & ecosystem | DONE FIXTURE_TESTED | surgical-finance; Pay/insurance reuse; Gate D OPEN |
| 6 Intelligent ops | DONE BUILT OFF | Ops control center + hospital/travel partner portal scaffolds |
| 7 Qualification | DONE | 13/13 domain; §75 mapped; DB int `surgical-care.int.spec.ts` (tenant/facility isolation) |
| 8 Feature freeze | DONE (eng) / ENABLEMENT NO-GO | `FINAL_PLATFORM_FEATURE_FREEZE_MANIFEST.md` |

## Shipped tips (update after push)

| Repo | Tip |
|------|-----|
| Workspace | this close-out commit |
| Platform | `fa37f193` |
| Contracts | `1.82.0` |
| Engines | **0.19.2** |

## Release decisions

| Scope | Decision |
|-------|----------|
| Synthetic engineering / fixture rehearsal | CONDITIONAL GO |
| Flag ON / domestic pilot / international pilot / Egypt commercial | NO-GO |
| Live travel / live Pay | NO-GO |

## Residual open (external, not unfinished engineering)

See `SURGICAL_FOUNDER_ACTIONS_REQUIRED.md` SF-01…08 and `SURGICAL_RESIDUAL_RISK_REGISTER.md`.
