# Surgical journey state machines

**Implementation:** `platform/engines/surgical-journey.ts` (FIXTURE_TESTED)

## Principle

Do **not** use one state machine to replace independent clinical, quotation, payment, insurance, facility, accommodation, transport, recovery, and travel-clearance states.

`JourneyStatus` is **derived** (plus explicit ON_HOLD / CANCELLED / COMPLICATION_ESCALATED).

## Domain states

| Domain | States (summary) |
|--------|------------------|
| Quotation | DRAFT → ISSUED → ACCEPTED / REJECTED / EXPIRED / WITHDRAWN |
| Payment | NOT_REQUIRED / PENDING / PARTIAL / SETTLED / refunds |
| Insurance | UNKNOWN / PENDING_VERIFICATION / AUTHORIZED / DENIED / NOT_APPLICABLE |
| Clinical assessment | NOT_STARTED → … → PROPOSED / UNSUITABLE / REFERRED / COMPLETED |
| Medical readiness | NOT_STARTED / PENDING / APPROVED / BLOCKED |
| Facility reservation | NONE / HOLD / CONFIRMED / EXPIRED / CANCELLED |
| Accommodation / transport | NONE → REQUESTED → … |
| Recovery / travel clearance | clinician-gated; **no** days-since-surgery rule |

## High-risk transition rules

- `PROCEDURE_CONFIRMED` requires `medicalReadiness=APPROVED` **and** `clinicalConsentRecorded=true` and a CLINICIAN (or SYSTEM) actor.
- Coordinators cannot approve readiness.
- Travel clearance requires clinician approval; generic day counts alone fail closed.
