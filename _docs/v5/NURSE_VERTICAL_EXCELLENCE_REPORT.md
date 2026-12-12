# Kiorly Nurse: V5 Part 9 reconciliation (Wave 0)

Dated 12 Dec 2026. Repository `mshall/kiorly-clinic` at `8724911e` (Nurse is an edition of the Clinic codebase: `apps/api/src/nurse`, `home-visits`, `packages/field-visit`). Same method and limits as the Clinic report: source-sampled, not an independent audit, no live data touched.

| V5 section | Requirement | Class | What exists (source) | Gap |
|---|---|---|---|---|
| §89 | Care plan management | IMPLEMENTED_UNVERIFIED | `nurse/care-plan*.ts`, `visit-plan*.ts`, `home-visits/home-visit-booking.service.ts` | Revision authority and escalation criteria not re-verified |
| §90 | Credential-aware assignment | PARTIAL | Home-visit booking refuses a clinician whose verification is not VERIFIED (`home-visits/home-visit.service.ts`, code `CLINICIAN_NOT_VERIFIED`); verification expires and re-verifies from `ProfessionalRegistration.expiresAt` and `ClinicianVerification.nextReverifyAt` (PRVER03); `nurse/shift-overlap.contract.ts` makes shifts a hard constraint; gender restriction in `home-visits/home-visit-rules.ts` | Required-skill matching and a check that the registration covers the whole visit are not in the assignment path. The new `replacement-candidates.ts` models both and can be fed from `ProfessionalRegistration`. Corrected 12 Dec 2026: the first version of this row said no credential check existed, which was wrong |
| §91 | Electronic visit verification | PARTIAL | `home-visits/home-visit-safety.*` (timer, SOS, unsafe abort), `visit-record.service.ts` | Check-in and check-out with location evidence and exception reporting not found as one flow |
| §92 | Emergency staff replacement | MISSING | keyword search found nothing | **BUILT this pass:** `nurse/replacement-candidates.ts` (pure ranking with hard eligibility rules, 8 tests, PR `mshall/kiorly-clinic#133`). Not wired to a service, no coordinator screen |
| §93 | Route optimization | SCAFFOLD_ONLY | `home-visits/maps/mock-route-maps.adapter.ts` (mock and an unwired real adapter) | No optimizer; no infeasibility report |
| §94 | Field workforce experience | PARTIAL | `packages/field-visit`, nurse routes, mobile modules | Offline scope for notes, vitals and signing to be re-qualified on device (UNVERIFIED) |
| §95 | Family Care Portal | PARTIAL | `nurse/family-update.service.ts` | Authorisation model for non-patient viewers not verified |
| §96 | Workforce and credential governance | PARTIAL | `ProfessionalRegistration` (register code, number, expiry), `ClinicianVerification` with expiry reminder stages (`expiryReminderStage`) and automatic EXPIRED status, `clinician-verification`, `scope-of-practice`, `hr` | Training and competency records for nursing not found. Corrected 12 Dec 2026 (earlier row said expiry reminders were not found) |
| §97 | Incident management | IMPLEMENTED_UNVERIFIED | `nurse/incidents.service.ts` (no flag, Nurse edition only) | Corrective action and handover tracking not confirmed |
| §98 | Visit profitability | PARTIAL | `nurse/nurse-metrics.service.ts` | Travel, consumables and equipment cost allocation not verified |
| §99 | Dispatch center | MISSING | none as one workspace | Compose from existing visit, shift and incident data |

## Counts
VERIFIED_COMPLETE 0, IMPLEMENTED_UNVERIFIED 2, PARTIAL 6, SCAFFOLD_ONLY 1, MISSING 2, BUILT this pass 1 (replacement ranking, not wired).

## Not done and why
- No route optimizer, dispatch screen, EVV flow or credential gate was built; these touch the assignment path and need the existing transaction and advisory-lock tests to be extended, which a pure module cannot honestly claim.
- Real maps, devices and offline sync remain UNVERIFIED. Nothing was enabled; the live pilot was not touched.

## Why wiring was not done in this pass
Exposing the ranking needs a service method, an endpoint, a feature flag entry, a regenerated `apps/api/openapi/openapi.json` (CI drift check), and tests against a database. Each CI round trip on the Clinic repo takes about 16 minutes. I chose to record this as the next step rather than push an unverified endpoint into the repo that deploys the live pilot.

## Update 12 Dec 2026 (evening)
- Shared engine adopted: the local ranking module was removed; `replacement-suggest.ts` is a thin adapter over `workforcePlan.replacement` (@kiorex/engines 0.25.0). kiorly-clinic PRs 138, 141, 147 merged (main `6a05b45`, kiorex identical).
- §90 and §92 now BUILT behind flags: `GET /nurse/workforce/visits/:visitId/replacements` (`nurse.replacement_suggestions`) and `GET /nurse/workforce/payroll-draft` (`nurse.payroll_draft`). Both launch-locked, default OFF, proposal/draft only. Evidence: `NURSE_ASSIGNMENT_AND_ROUTE_EVALUATION.json` (FIXTURE_TESTED). Database query paths UNVERIFIED (no integration test yet). Still not in the live assignment transaction path.
- Still open: route optimiser (SCAFFOLD_ONLY), dispatch view, leave and workload inputs, qualityMonitor credential-expiry findings, visit verification (EVV) flow.
