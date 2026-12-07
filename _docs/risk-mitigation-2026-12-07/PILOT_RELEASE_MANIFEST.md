# Pilot / release manifest (Wave 4 — engineering view)

**Date:** 2026-12-07  
**Enablement verdict:** **NO-GO** for marketplace, Pay LIVE, messaging, Gate G.  
**Local Mode A Clinic:** **CONDITIONAL GO** for continued development behind OFF flags.

## Repository tips (at program write)

| Repo | Branch tip | Notes |
|---|---|---|
| Clinic (`kiorly-clinics-management`) | `cea0fc05` + local ADR-110 invite work | Do not deploy-trigger push without `[skip ci]` / founder auth |
| Workspace (`kiorex-v2`) | `5e7c39b` + risk-mitigation docs | Docs + country-pack test |
| Engines / contracts | 0.16.0 / 1.79.0 pins | Acquisition helpers FIXTURE_TESTED |

## Flags (must remain OFF for enablement)

- `patients.marketplace_acquisition`
- `kiorex.patient_acquisition_activation`
- Clinical AI / Pay LIVE / regulated vertical gates per DECISIONS.json

## Migrations

- Additive: `20270408160000_adr110_marketplace_acquisition_invite` (Clinic) — no drop; `sentAt` unused.

## Rollback

- Feature isolation via flags; invite APIs return FEATURE_DISABLED when OFF.
- Migration forward-only additive; unused table is safe.

## Test evidence (this program)

| Suite | Result |
|---|---|
| Clinic `acquisition-invite.node.test.ts` | run in session |
| Clinic marketplace acquisition existing tests | retained |
| Platform `country-pack-conformance.node.test.ts` | run in session |
| Unit economics fixture test | run in session |
| Full `npm run ci:test` | run before any authorized push |

## 18-provider pilot

Prepared only — **not activated**. Protect Dr Ahmed Shall live pilot data (no mutation from this program).

## GO/NO-GO

| Scope | Decision |
|---|---|
| Ship docs + OFF-flag invite scaffold | GO (engineering) after tests |
| Turn flags ON / live invites | **NO-GO** — counsel + ADR-110-enable prerequisites |
| AWS deploy from Clinic main | **NO-GO** unless founder asks + data-safety review |
