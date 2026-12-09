# D1 — Surgical Care & Medical Travel route / operation inventory

Generated 2026-12-09 from `surgical-care.controller.ts` + `surgical-care.policy.ts` (54 routes, 53 operations). Deny-by-default: a handler without a registered `@SurgicalOp` is refused by `SurgicalPolicyGuard` (unit test `surgical-care.policy.unit.spec.ts`). Role is necessary, never sufficient: the scope column is enforced in the service before any read or write (`caseFor`, `scopesOf`, representative grants).

Role groups: CLIN = clinician, surgeon, doctor · OPS = ops_admin, super_admin. `super_admin`/`ops_admin` can NOT act as clinician. Step-up: policy-declared (`stepUp`) but NOT yet enforced — see register.

| Method | Route | Operation | Roles | Scope | Audit | Maker-checker | Purpose |
|---|---|---|---|---|---|---|---|
| GET | `/api/v1/surgical-care/procedures` | `catalogue.read` | READERS | NONE | no | no | discover published procedures |
| POST | `/api/v1/surgical-care/procedures/draft` | `catalogue.draft` | OPS | OPS_ONLY | yes | no | maker: draft procedure |
| POST | `/api/v1/surgical-care/procedures/:procedureId/publish` | `catalogue.publish` | CLIN | NONE | yes | yes | checker: clinical review + publish (reviewer = principal, not the drafter) |
| GET | `/api/v1/surgical-care/packages/compare` | `package.compare` | READERS | NONE | no | no | compare published package templates |
| POST | `/api/v1/surgical-care/packages` | `package.create` | OPS | OPS_ONLY | yes | no | maker: draft package |
| POST | `/api/v1/surgical-care/packages/:id/publish` | `package.publish` | OPS | OPS_ONLY | yes | yes | checker: publish immutable package version |
| POST | `/api/v1/surgical-care/ops/scopes` | `scope.grant` | OPS | OPS_ONLY | yes | no | grant or revoke a facility / travel-partner scope |
| POST | `/api/v1/surgical-care/cases` | `case.create` | patient | NONE | yes | no | patient creates own inquiry (subject bound to principal) |
| GET | `/api/v1/surgical-care/cases` | `case.list` | patient, CLIN, coordinator, OPS | CASE_PARTICIPANT | no | no | list cases the principal participates in |
| GET | `/api/v1/surgical-care/cases/:id` | `case.read` | patient, CLIN, coordinator, OPS | CASE_PARTICIPANT | no | no | read a case (role-specific projection) |
| GET | `/api/v1/surgical-care/cases/:id/workspace` | `case.workspace` | patient, CLIN, coordinator, OPS | CASE_PARTICIPANT | no | no | case workspace (role-specific projection) |
| POST | `/api/v1/surgical-care/cases/:id/coordinator` | `case.assignCoordinator` | OPS | OPS_ONLY | yes | no | assign coordinator |
| POST | `/api/v1/surgical-care/cases/:id/clinician` | `case.assignClinician` | OPS | OPS_ONLY | yes | no | explicit clinician (re)assignment with reason; resets consent + readiness for re-review |
| POST | `/api/v1/surgical-care/cases/:id/facility` | `case.assignFacility` | OPS | OPS_ONLY | yes | no | bind facility / organisation to the case |
| POST | `/api/v1/surgical-care/cases/:id/representatives` | `representative.grant` | OPS | OPS_ONLY | yes | no | record a verified guardian/representative grant |
| POST | `/api/v1/surgical-care/cases/:id/assessment` | `clinical.assessment` | CLIN | ASSIGNED_CLINICIAN | yes | no | record assessment outcome |
| POST | `/api/v1/surgical-care/cases/:id/clinical-evidence` | `clinical.evidence` | CLIN | ASSIGNED_CLINICIAN | yes | no | record authoritative clinical evidence |
| POST | `/api/v1/surgical-care/cases/:id/clinical-evidence/verify` | `clinical.evidenceVerify` | OPS | OPS_ONLY | yes | yes | checker: verify identity + credentials/privileges of the recorded evidence (not the recording clinician) |
| POST | `/api/v1/surgical-care/cases/:id/clinical-consent` | `clinical.consent` | CLIN | ASSIGNED_CLINICIAN | yes | no | attest clinical consent (version specific) |
| POST | `/api/v1/surgical-care/cases/:id/clinical-consent/revoke` | `clinical.consentRevoke` | patient, CLIN | CASE_PARTICIPANT | yes | no | revoke clinical consent |
| POST | `/api/v1/surgical-care/cases/:id/readiness/approve` | `clinical.readiness` | CLIN | ASSIGNED_CLINICIAN | yes | no | approve medical readiness |
| POST | `/api/v1/surgical-care/cases/:id/payment-fixture` | `payment.fixture` | OPS | OPS_ONLY | yes | no | SYNTHETIC-ONLY deposit fixture (fails closed outside an explicit synthetic environment) |
| POST | `/api/v1/surgical-care/cases/:id/insurance` | `insurance.set` | finance, OPS | OPS_ONLY | yes | no | insurance domain state; AUTHORIZED needs an evidence reference |
| POST | `/api/v1/surgical-care/cases/:id/quotations` | `quote.issue` | coordinator, OPS | ASSIGNED_COORDINATOR | yes | no | issue quotation from a published template |
| POST | `/api/v1/surgical-care/quotations/:quotationId/accept` | `quote.accept` | patient | OWN_CASE | yes | no | accept quotation (role derived from ownership / representative grant) |
| POST | `/api/v1/surgical-care/quotations/:quotationId/expire` | `quote.expire` | coordinator, OPS | ASSIGNED_COORDINATOR | yes | no | expire a quotation past validUntil (server clock) |
| POST | `/api/v1/surgical-care/cases/:id/complication` | `case.complication` | patient, CLIN, coordinator, OPS | CASE_PARTICIPANT | yes | no | escalate complication (never blocked by money) |
| POST | `/api/v1/surgical-care/cases/:id/companions` | `case.companion` | patient | OWN_CASE | yes | no | register companion without clinical access |
| POST | `/api/v1/surgical-care/cases/:id/travel-clearance` | `clinical.travelClearance` | CLIN | ASSIGNED_CLINICIAN | yes | no | clinician travel clearance decision |
| GET | `/api/v1/surgical-care/ops/control-center` | `ops.controlCenter` | OPS | OPS_ONLY | no | no | operations control centre |
| POST | `/api/v1/surgical-care/ai/assist` | `ai.assist` | READERS | NONE | no | no | AI admin-assist intent check (role derived from principal) |
| POST | `/api/v1/surgical-care/finance/scenario` | `finance.scenario` | finance, OPS | NONE | no | no | illustrative commercial scenario |
| POST | `/api/v1/surgical-care/finance/refund-preview` | `finance.refundPreview` | finance, OPS | NONE | no | no | component refund preview |
| POST | `/api/v1/surgical-care/finance/economics` | `finance.economics` | finance, OPS | NONE | no | no | case unit economics |
| GET | `/api/v1/surgical-care/partners/hospital/:facilityRef/cases` | `partner.hospitalCases` | hospital_partner, OPS | FACILITY_PARTNER | no | no | facility-scoped queue (no intake, no evidence) |
| POST | `/api/v1/surgical-care/cases/:id/facility-hold` | `facility.hold` | coordinator, OPS | ASSIGNED_COORDINATOR | yes | no | facility hold on a real interval |
| POST | `/api/v1/surgical-care/cases/:id/facility-hold/confirm` | `facility.holdConfirm` | coordinator, OPS | ASSIGNED_COORDINATOR | yes | no | confirm facility hold |
| POST | `/api/v1/surgical-care/cases/:id/facility-hold/expire` | `facility.holdExpire` | coordinator, OPS | ASSIGNED_COORDINATOR | yes | no | expire facility hold (server clock) |
| POST | `/api/v1/surgical-care/cases/:id/facility-hold/cancel` | `facility.holdCancel` | coordinator, OPS | ASSIGNED_COORDINATOR | yes | no | cancel facility hold |
| POST | `/api/v1/surgical-care/cases/:id/facility-hold/extend` | `facility.holdExtend` | coordinator, OPS | ASSIGNED_COORDINATOR | yes | no | extend facility hold within bounds |
| POST | `/api/v1/surgical-care/cases/:id/second-opinion` | `clinical.secondOpinion` | CLIN, coordinator | CASE_PARTICIPANT | yes | no | request linked second-opinion case |
| POST | `/api/v1/surgical-care/cases/:id/interpreter` | `case.interpreter` | patient, CLIN, coordinator, OPS | CASE_PARTICIPANT | yes | no | interpreter request / assignment |
| POST | `/api/v1/surgical-care/cases/:id/link-operation` | `case.linkOperation` | coordinator, OPS | ASSIGNED_COORDINATOR | yes | no | link Clinic Operation external ref |
| POST | `/api/v1/surgical-care/cases/:id/procedure-phase` | `clinical.procedurePhase` | CLIN | ASSIGNED_CLINICIAN | yes | no | advance procedure phase |
| POST | `/api/v1/surgical-care/cases/:id/discharge-plan` | `clinical.discharge` | CLIN | ASSIGNED_CLINICIAN | yes | no | set discharge care plan |
| POST | `/api/v1/surgical-care/cases/:id/return-home` | `clinical.returnHome` | CLIN | ASSIGNED_CLINICIAN | yes | no | return-home clearance |
| POST | `/api/v1/surgical-care/cases/:id/follow-up/start` | `clinical.followUp` | CLIN, coordinator | CASE_PARTICIPANT | yes | no | start / complete follow-up |
| POST | `/api/v1/surgical-care/cases/:id/follow-up/complete` | `clinical.followUp` | CLIN, coordinator | CASE_PARTICIPANT | yes | no | start / complete follow-up |
| POST | `/api/v1/surgical-care/travel/reservations` | `travel.create` | coordinator, OPS | ASSIGNED_COORDINATOR | yes | no | MANUAL-mode reservation |
| POST | `/api/v1/surgical-care/travel/reservations/:id/expire` | `travel.expire` | coordinator, travel_partner, OPS | TRAVEL_PARTNER | yes | no | expire travel hold (server clock) |
| POST | `/api/v1/surgical-care/travel/reservations/:id/confirm` | `travel.confirm` | coordinator, travel_partner, OPS | TRAVEL_PARTNER | yes | no | confirm MANUAL reservation (server clock) |
| POST | `/api/v1/surgical-care/travel/reservations/:id/extend` | `travel.extend` | coordinator, OPS | ASSIGNED_COORDINATOR | yes | no | extend accommodation |
| GET | `/api/v1/surgical-care/travel/partners/:partnerId/reservations` | `travel.partnerQueue` | travel_partner, OPS | TRAVEL_PARTNER | no | no | logistics-only partner queue |
| POST | `/api/v1/surgical-care/travel/disruptions` | `travel.disruption` | coordinator, OPS | ASSIGNED_COORDINATOR | yes | no | plan disruption (no automatic medical reschedule) |

## Non-HTTP entry points

| Entry point | Policy |
|---|---|
| `SurgicalCareService.onPaySubjectEvent` (Kiorly Pay outbox, subject `SURGICAL_CASE`) | only path to settlement; flag re-checked; case + accepted quotation + currency + amount + unique payment id correlated; idempotent receipt + domain update in one row-locked transaction |
| Scheduled workers / exports / webhooks | none exist for Surgical (hold expiry is lazy, conditional and server-clock based; reconciliation is retry-safe by construction). Any future worker must register an operation here. |
| Signed document URLs / attachments | none in Surgical today (partners never receive documents; `assertPartnerDocumentAccess` retained for future use) |
