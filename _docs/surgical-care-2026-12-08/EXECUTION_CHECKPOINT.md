# Surgical Care & Medical Travel — EXECUTION_CHECKPOINT

**Date:** 2026-12-08 (Wave 0–1 started)  
**Programme folder:** `_docs/surgical-care-2026-12-08/`  
**Ownership:** Kiorex product domain (orchestration) + `@kiorex/engines` pure helpers **0.19.0**  
**Not a new logical engine number** — composes E09 onboarding, credential-expiry, E21 pathway patterns, E30/E34 Pay/Insurance, MessagingHub, Health Passport.

## Wave status

| Wave | Status | Evidence |
|------|--------|----------|
| 0 Discovery | DONE | This folder + code audit |
| 1 Shared foundation | DONE (FIXTURE_TESTED) | engines 0.19.0; `platform/test/surgical-care-programme.test.ts` **9/9** |
| 2 Marketplace | IN PROGRESS (BUILT OFF) | Platform worktree `surgical-care-w1`: catalogue/case APIs behind `kiorex.surgical_care` |
| 3 Case management | PARTIAL | Case intake + coordinator + clinical consent + readiness assert wired; full assessment UI OPEN |
| 4 Scheduling & travel | PARTIAL (MANUAL) | `kiorex.surgical_travel` OFF; MANUAL reservation API scaffold; no live partner APIs |
| 5 Financial & ecosystem | PLANNED | Reuse Kiorly Pay + E34; allocation helpers in engines; no second ledger |
| 6 Intelligent ops | PLANNED | AI admin guard FIXTURE_TESTED; ops control center OPEN |
| 7 Qualification | PARTIAL | Domain 9/9; full §75 E2E harness OPEN |
| 8 Feature freeze | BLOCKED | External counsel, partners, pilot approvals |

## Baselines (local tips at programme start)

| Repo | Branch / tip | Notes |
|------|--------------|-------|
| Workspace `kiorex-v2` | `main` `d9cb212` | Docs + engines source (pushed) |
| `kiorex-platform` | `main` `e04aac56` | Surgical Care API scaffold + engines 0.19.0 (pushed) |
| `clinics-management` | unchanged this wave | Clinic `Operation` = local surgical SoR; reuse, do not replace |
| `@kiorex/engines` | **0.19.0** | New surgical-* modules |
| `@kiorex/contracts` | **1.82.0** `529682b` | Flags `kiorex.surgical_care`, `kiorex.surgical_travel` Launch-locked OFF |

## Non-negotiables (this programme)

- No flag ON, no live travel booking, no real payments, no real patient PHI, no AWS Clinic deploy from this work without founder ask
- Clinic `main` pushes use `[skip ci]` unless founder wants deploy
- Payment ≠ clinical readiness; quotation acceptance ≠ clinical consent; AI cannot approve surgery
- Hotels / ordinary transport never receive diagnoses
- Manual travel mode is a complete ops path — product is not blocked on commercial travel APIs
- GMV ≠ platform revenue

## Next (same programme)

1. Pack/vendor engines 0.19.0 into platform; green unit + migrate on private DB
2. Patient surgical workspace UI (AR/EN) behind flag
3. Hospital / travel partner portal scaffolds
4. Wire quotation persistence + Pay deposit refs (fixture)
5. Expand E2E evidence JSON for §75 synthetic journeys
6. Update `LLM_HANDOFF.md` after push
