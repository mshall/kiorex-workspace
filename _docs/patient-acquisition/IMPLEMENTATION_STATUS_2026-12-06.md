# Patient marketplace acquisition — implementation status (6 Dec 2026)

Evidence labels only. **No live invitations. Flags OFF. Counsel + 18-provider pilot remain human gates.**

## Executive summary

| Area | Status |
|---|---|
| Shared engine (`patientMarketplaceAcquisition`) | BUILT / FIXTURE_TESTED (engines **0.16.0**, 12/12; was 0.15.0 eligibility/FSM) |
| Contracts flags 1.79.0 | BUILT / FIXTURE_TESTED (launch-locked OFF; pack must follow `generate+build`) |
| Clinic adapter | BUILT / LOCAL_UNIT_TESTED (evaluate-only, fail-open; `ci:test` green before push) |
| Invitation dispatch / permission UI | MISSING |
| Kiorex activation landing | BUILT / FIXTURE_TESTED (engines 0.16.0 + platform API/web; flag OFF) |
| Other vertical adapters | MISSING (reuse engine; Clinic is the reference) |
| Pilot / counsel | NEEDS_HUMAN |
| Release recommendation | **Do not enable** acquisition in production. Safe to ship Clinic adapter behind `[skip ci]` / locked flag. |

## Implementation matrix (P0 slice)

| Capability | Previous | Action | Final | Evidence |
|---|---|---|---|---|
| Mode A independence | COMPLETE | preserved | COMPLETE | evaluate skipped when flag OFF; registration path unchanged |
| Eligibility engine | MISSING | engines 0.15 | COMPLETE (pure) | `test/patient-marketplace-acquisition.test.ts` 10/10 |
| Launch-locked flags | MISSING | contracts 1.79 | COMPLETE | `patient-acquisition-1.79.test.ts` + catalogue |
| Clinic post-register hook | MISSING | `MarketplaceAcquisitionService` | PARTIAL (eval only) | marketplace node test 4/4; `ci:test` green |
| Invite send | MISSING | — | MISSING | — |
| Activation landing | MISSING | engines 0.16 + Kiorex API/web | COMPLETE (gated OFF) | engine 12/12; API unit 2/2 |
| Consent evidence store (marketplace purposes) | PARTIAL (clinic consent elsewhere) | reuse later | PARTIAL | ADR-110 purposes in engine constants only |
| Attribution classify | MISSING | engine helper | COMPLETE (pure) | engines unit |
| Cross-vertical wiring | MISSING | — | MISSING | — |

## Vertical readiness

| Vertical | Standalone | Connected | Invitation | Identity link | Consent | Attribution | E2E |
|---|---|---|---|---|---|---|---|
| Clinic (+ Nurse edition) | YES | N/A (flag OFF) | NO | NO | NO (marketplace) | helper only | unit only |
| Dental / Pharmacy / Lab / Radiology / Nurse product repos | YES (unchanged) | NO adapter | NO | NO | NO | NO | NO |

## Shared engines

| Engine | Existing/New | Changes | Consumers | Verification |
|---|---|---|---|---|
| `patientMarketplaceAcquisition` | New module in `@kiorex/engines` | Modes A–D eligibility, FSM, safe payload assert, attribution classify | Clinic API adapter | 10/10 FIXTURE_TESTED |
| Flag catalogue | Existing | +2 launch-locked keys | Clinic registry | vitest + Clinic ff01 |
| Notification / MessagingHub | Existing | unused for ADR-110 yet | — | — |
| Patient identity | Existing | not merged by acquisition | — | phone≠identity preserved |

## Engineering evidence (Clinic)

- Vendors: `vendor/kiorex-engines-0.15.0.tgz`, `vendor/kiorex-contracts-1.79.0.tgz` (repacked dist; catalogue 271 ≡ FLAG_CATALOGUE).
- Code: `apps/api/src/patients/marketplace-acquisition.service.ts` (+ module/service hook), flag registry + enforcement, `Docs/FEATURE_FLAGS.md`, `Docs/PATIENT_IDENTITY_CLINIC.md`.
- Stamp: `apps/api/openapi/events/CONTRACTS_VERSION` → 1.79.0.
- Tests: marketplace 4/4; ff01; wc-org-scope; contracts-pin; full `npm run ci:test` green on the commit set.

## Readiness scores (evidence-based)

| Dimension | Score | Note |
|---|---|---|
| Functional completeness (P0) | 55% | Engine + Clinic eval + Kiorex activation landing gated OFF; invite send still MISSING |
| Architecture quality | 80% | Reuses engines; no monolith acquisition service |
| Security / privacy (shipped slice) | 90% | Default OFF, fail-open, no PHI in invite path yet |
| Pilot readiness | 20% | Blocked on counsel, templates, activation UX, invite pipeline |
| Commercial launch | 0% | Explicitly not ready |

## Next (ordered)

1. Durable invitation + single-use token + MessagingHub templates (still behind flag); Clinic mints `kxpa1` claims for Kiorex `/activate/:token`.
2. ~~Kiorex activation landing gated by `kiorex.patient_acquisition_activation`.~~ **DONE (OFF).**
3. Thin adapters in other verticals (same engine).
4. Counsel + pilot approval before any flag ON or live send.
