# Kiorly Dental: V5 Part 8 reconciliation (Wave 0)

Dated 12 Dec 2026. Repository `mshall/kiorly-dental` at `d4f2948` plus origin/main at inspection time (public repository: no template or vendor source). Method: reading `packages/dental-domain/src`, `apps/dental-api/src` file names and `docs/clinical-command-center.md`, plus keyword probes. **This is a source-sampled classification, not an exhaustive verification and not an independent audit.** Nothing was run against real data. The Ivory private skin is a separate item: see `kiorly-premium-components` PR 23 (11 NOT_USED, 7 PENDING a signed-in check).

| V5 section | Requirement | Class | What exists (source) | Gap |
|---|---|---|---|---|
| §74 | Advanced odontogram | IMPLEMENTED_UNVERIFIED | `dental-domain/src/odontogram.ts`, `numbering.ts`, `charts.ts` | Clinical symbol review and adult plus primary dentition re-check not done here |
| §75 | Periodontal charting | PARTIAL | `dental-domain/src/perio.ts` | Specialist validation of the charting model required before any rule is on; no automatic diagnosis |
| §76 | Clinical Command Center | IMPLEMENTED_UNVERIFIED | `docs/clinical-command-center.md`, `command-center.ts`, web `today.js` | Role-specific views asserted by doc; not re-run |
| §77 | Treatment presentation | PARTIAL | `quotation.ts` (versioned, digest, priced; acceptance is money only) | A patient-readable presentation was missing. **BUILT this pass:** `dental-domain/src/presentation.ts` (pure, 5 tests, same PR `mshall/kiorly-dental#20`): blocks when a clinician explanation is missing, never adds alternatives, carries the notices that acceptance is not consent. Not wired to the API or screen |
| §78 | Treatment plan intelligence | IMPLEMENTED_UNVERIFIED | `treatment-plan.ts`, `plan-pipeline.ts`, follow-up of stalled accepted plans | Conversion-pressure guard not specified |
| §79 | Orthodontic workflows | PARTIAL | `specialty-records.ts`, `specialties.ts` | Appliance and adjustment history depth unverified |
| §80 | Implant workflows | PARTIAL | `specialty-records.ts`, `materials.ts` (batch) | Component serial traceability depth unverified |
| §81 | Prosthetic workflows | IMPLEMENTED_UNVERIFIED | `lab-work-orders.ts` | Remake and warranty not verified |
| §82 | Dental lab partner portal | MISSING | no portal code found | Needs canonical organization identity; scoped access to assigned cases only |
| §83 | Sterilization traceability | IMPLEMENTED_UNVERIFIED | `dental-domain/src/sterilization.ts`, `sterilizer-ops.ts`; doc says recorded cycles only, no countdown, no release by time | Manual evidence versus device telemetry labels not re-checked |
| §84 | Material and procedure economics | PARTIAL | `materials.ts`, `fi.ts` cost by plan item with lab cost required for lab procedures | No contribution by procedure, chair or practitioner with revenue counted once. **BUILT this pass:** `dental-domain/src/economics.ts` (pure, 6 tests; PR `mshall/kiorly-dental#20`) |
| §85 | Recall | IMPLEMENTED_UNVERIFIED | `dental-domain/src/recall.ts`, `/v1/recalls`, opt-in and cooldown | |
| §86 | Digital Smile Design | NOT_APPLICABLE for now | P2, external | Stay disabled |

## Counts (12 rows)
IMPLEMENTED_UNVERIFIED 6, PARTIAL 4, MISSING 1, NOT_APPLICABLE 1, VERIFIED_COMPLETE 0. Built this pass: economics core and presentation builder (11 new tests; domain 65/65). Root typecheck clean; `test:unit` domain 60/60, arch 27 pass (2 skipped upstream); all private ledger rows for Ivory handled in `kiorly-premium-components`.

## Rules the new code follows
- Revenue for a procedure is the newest ACCEPTED quotation line only; an issued, declined or superseded line supports none; planned work counts for nothing.
- An unknown material, lab, chair-time or compensation cost gives no contribution and names what is missing; a procedure that needs no lab has lab 0.
- A group reports contribution over its complete procedures and counts the incomplete ones.

## Not done (next, in order)
1. Wire the economics core into `fi.ts` and the Financial Command Center with configured chair cost per minute and a compensation rule.
2. Wire the presentation builder into a route and the plan screen.
3. Lab partner portal on the shared organization identity.
4. Specialist review of perio, ortho and implant records before any rule is turned on; clinical flags stay OFF.
