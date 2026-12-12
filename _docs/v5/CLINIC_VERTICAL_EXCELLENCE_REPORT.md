# Kiorly Clinic: V5 Part 4 reconciliation (Wave 0)

Dated 12 Dec 2026. Repository `mshall/kiorly-clinic` at `8724911e`. Method: source inspection by file and keyword search plus the existing Final Product Depth scorecards. **This is a source-sampled classification, not an exhaustive verification and not an independent audit.** Nothing here was run against the live pilot or real data. Evidence labels follow the repo rules (BUILT, FIXTURE_TESTED, DEPLOYED, UNVERIFIED).

| V5 section | Requirement | Class | What exists (source) | Gap |
|---|---|---|---|---|
| §15 | Clinical Command Center | PARTIAL | `apps/api/src/encounters`, `clinical`, `front-desk` | No single encounter workspace verified end to end; wrong-patient and stale-context guards not re-tested in this pass |
| §16 | Specialty Pack Framework | PARTIAL | `clinical/launch-specialty-templates.ts` (11 launch specialties with reviewed templates), `clinical/specialty-packs.service.ts` (paid add-ons), `clinical/physio-pack.ts` | Templates are forms, not a versioned governed framework with structured observations, diagrams and rules |
| §17 | Pediatrics, cardiology, dermatology, orthopedics, ophthalmology, ob/gyn, internal medicine | PARTIAL | Listed in `LAUNCH_SPECIALTIES` | Specialty-specific measurements, growth charts and body mapping not found; clinical review of rules still required |
| §17 | Diabetes and endocrinology | MISSING | Not in `LAUNCH_SPECIALTIES` | Needs clinical review before any rule is switched on |
| §17 | Physiotherapy | PARTIAL | `clinical/physio*.ts`, flag `clinic.physio_followup_reminders` | Outcome measures and home exercise plans not verified |
| §18 | Digital intake (pre-arrival) | IMPLEMENTED_UNVERIFIED | `scheduling/prearrival.*` (CM11), flags OFF | Needs per-org gate |
| §19 | Smart scheduling and waiting list | IMPLEMENTED_UNVERIFIED | `scheduling` waitlist and offers endpoints, `comms-hub` offer events, `scheduling/slot-engine.ts`, no-show fields in `appointments` | CM12 waiting-room lane OFF; concurrency not re-tested here |
| §20 | Patient Recall Intelligence | PARTIAL | Recall reminders only for dental and physio flags | General approved-follow-up queue was missing. **BUILT this pass:** `appointments/recall-queue.ts` (pure, 4 tests, PR `mshall/kiorly-clinic#133`). Not wired to a service or screen, so not usable by clinics yet |
| §21 | AI Medical Scribe | IMPLEMENTED_UNVERIFIED | Flag `clinic.ai_scribe` in `feature-flags/feature-flag-keys.ts`, `clinic-ai` module | Draft-only guarantee and Arabic quality not verified here; provider stays mock |
| §22 | Operational intelligence | PARTIAL | `financial-intelligence/command-center.service.ts`, `reports` | Waiting time, room utilisation, referral completion not confirmed |
| §23 | Clinic financial intelligence | PARTIAL | `financial-intelligence/clinic-fi*.ts`, `clinic-accounting.service.ts` | Per doctor, specialty and branch profitability with an approved cost method not verified |
| §24 | Optimization (no-show, capacity, staffing) | MISSING | none | P1; needs historical data and a fairness review |

## Counts
VERIFIED_COMPLETE 0, IMPLEMENTED_UNVERIFIED 3, PARTIAL 7, MISSING 2 (diabetes pack, optimization), BUILT this pass 1 (recall queue, not wired).

## Not done and why
- No UI, controller, flag or migration was added. The live Clinic pilot was not touched.
- Clinical rules in specialty packs need clinician review; nothing was enabled.
- Qualification scenarios 1 to 18 were not run in this pass.
