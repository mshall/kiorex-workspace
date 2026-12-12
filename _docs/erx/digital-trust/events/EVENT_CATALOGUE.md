# e-Prescription and Digital Trust: event catalogue

Work package WP9, matrix row EVT-01, spec section 34. Schemas live in `kiorly-contracts` (package `@kiorex/contracts`, legacy package name, documented migration debt) from version 1.85.0, folder `events/`. Evidence: schemas and contract tests are FIXTURE_TESTED; **no producer emits any of the new events yet** (BUILT in contracts only, flags stay OFF).

Spec section 34 lists **36** event names (the programme brief says 37; the spec text is the source). Two already exist under the same name (`PrescriptionIssued`, `PrescriptionSuperseded`), so 34 are new.

## Naming

PascalCase, past tense, `<Aggregate><Fact>`, as the existing `PrescriptionIssued`. No `Kiorex` in any new name. Existing wire names are never renamed: the three Kiorly-named events that replace an older wire name are **co-emitted** with it until a reviewed major retires the old one (90-day dual support, contracts rule).

| New name | Existing wire name | Relation |
|---|---|---|
| `PrescriptionShared` | `PRESCRIPTION_SHARED` | co-emit; new schema file is `PrescriptionShared.v1.schema.json` only to avoid a generated type clash |
| `PrescriptionRevoked` | `PrescriptionCancelled` | co-emit; Revoked adds version and a closed reason |
| `MedicationFullyDispensed` | `DispenseCompleted` | co-emit; DispenseCompleted is the pharmacy order fact, FullyDispensed the entitlement fact |
| `PrescriptionIssued`, `PrescriptionSuperseded` | same | unchanged |
| `PrescriptionPharmacyChosen`, `SerialDispensed`, `MedicationOrderShared`, `DentalPrescriptionIssued` | n/a | exist, outside the spec 34 list, unchanged |

## Minimal payload rules

1. Every new event is classified `NO_PATIENT_REFERENCE` and `CROSS_PRODUCT` in `events/classification.json`.
2. The `data` object is closed (`additionalProperties: false`). Common fields on all: `eventVersion`, `tenantId`, `country`, `correlationId`. Optional on all: `actorRole` (closed class), `actorRef` (opaque id), `policyVersion`, `evidenceRef` (opaque pointer).
3. `prescriptionId` is a **protected reference**. Clinical content (items, doses, diagnosis, patient identity) is fetched by an authorised, audited call to the owning product, never read from the stream.
4. No patient reference, drug names, free text, clarification text, provider or gateway messages, tokens, QR tokens, keys, JWS or document bytes. Reasons are closed codes. Contract test `erx-trust-1.85.test.ts` checks closed objects, forbidden field names and that every string is an id, enum, pattern, format or length-bounded.
5. The existing PHI-like field ratchet in contracts (`phi-in-events.test.ts`) also runs over the new schemas.

## Delivery rules

| Concern | Rule |
|---|---|
| Outbox | Producer writes the event in the same database transaction as the state change (transactional outbox, as Clinic and Pharmacy already do). No dual write. |
| Idempotency | Consumers de-duplicate on `eventId` and, for state-changing handlers, on the business key (`prescriptionId` plus `versionNo`, `reservationId`, `submissionId`). A second delivery changes nothing. Existing `inbox-runner.ts` is the pattern. |
| Ordering | Not guaranteed across aggregates. Consumers apply the state machine and ignore an event that is stale for the current state; they never assume order. |
| Retry | At-least-once, exponential backoff with jitter, capped attempts, then dead-letter. A permanent validation failure goes straight to the DLQ with no retry. |
| DLQ | One DLQ per consumer, same minimal payload (no enrichment), reason code and attempt count added. Ops views list DLQ items read-only (OPS-01). A human or a documented runbook step decides; nothing auto-discards. |
| Replay | Replay is an operation, not a default: it needs a role with the replay permission, a bounded window and a target consumer, it is audit-chained, and it re-delivers the original event with its original `eventId` so idempotent consumers absorb it. Replaying into a consumer that has no idempotency key is refused. Events older than the retention window are not replayable. |
| Schema versioning | `eventVersion` in `data`. Additive changes keep the version; a breaking change is a new event type or a major with 90 days of dual support. Consumers ignore unknown optional fields only where the schema is open; these schemas are closed, so a producer adds a field only with a contract release first. |
| Correlation | `correlationId` on every event and propagated into OpenTelemetry trace attributes (never as a metric label). |
| Reconciliation | A scheduled job compares ledger, pharmacy and national submission state for the same `prescriptionId`; differences raise `kiorly.erx.reconciliation.failure` and an Ops queue item. |
| Sagas | Signing and dispensing are orchestrated as sagas owned by WP2 and WP5. Compensation is explicit (release reservation, mark signing failed); this catalogue only fixes the event names. |
| Audit | Every event that records a material action also writes an audit-chain row (AUD-01). The event is not the audit record. |
| Flags | Producers emit only when the matching e-Rx flag is on. Flags are OFF by default. |

## The 34 new events

Stage groups follow the prescription lifecycle. "Extra payload" lists the fields beyond the common set and `prescriptionId`.

| Event | Stage | Producer | Aggregate | Extra payload | Older wire name |
|---|---|---|---|---|---|
| PrescriptionCreated | AUTHORING | kiorly-clinic | Prescription | versionNo | none |
| PrescriptionUpdated | AUTHORING | kiorly-clinic | Prescription | versionNo | none |
| PrescriptionClinicalReviewCompleted | AUTHORING | kiorly-clinic | Prescription | versionNo, reviewOutcome, alertCount, overrideCount | none |
| PrescriptionReadyForSignature | SIGNING | kiorly-clinic | Prescription | versionNo, digestSha256 | none |
| PrescriptionSignatureRequested | SIGNING | kiorly-clinic | SigningSession | signingSessionId, providerId, assuranceLevel, versionNo | none |
| PrescriptionSignatureCompleted | SIGNING | kiorly-clinic | SigningSession | signingSessionId, providerId, assuranceLevel, digestSha256, signedAt | none |
| PrescriptionSignatureFailed | SIGNING | kiorly-clinic | SigningSession | signingSessionId, providerId, failureCode, retryable | none |
| PrescriptionShared | ISSUED | kiorly-clinic | Prescription | audience, channel | PRESCRIPTION_SHARED (co-emit) |
| PrescriptionVerified | VERIFICATION | kiorex | Prescription | verdict, callerClass, latencyMs | none |
| PrescriptionVerificationFailed | VERIFICATION | kiorex | Prescription | verdict, callerClass, suspicious | none |
| PrescriptionRevoked | LIFECYCLE | kiorly-clinic | Prescription | versionNo, revokedAt, reasonCode | PrescriptionCancelled (co-emit) |
| PrescriptionExpired | LIFECYCLE | kiorly-clinic | Prescription | expiredAt | none |
| PharmacyPrescriptionAccepted | PHARMACY | kiorly-pharmacy | PharmacyOrder | pharmacyId, acceptedAt | none |
| PharmacyPrescriptionRejected | PHARMACY | kiorly-pharmacy | PharmacyOrder | pharmacyId, reasonCode | none |
| PharmacistClarificationRequested | PHARMACY | kiorly-pharmacy | Clarification | clarificationId, pharmacyId, topic | none |
| MedicationAvailabilityConfirmed | PHARMACY | kiorly-pharmacy | PharmacyOrder | pharmacyId, linesTotal, linesAvailable | none |
| MedicationReserved | DISPENSING | kiorly-pharmacy | DispensingReservation | reservationId, pharmacyId, expiresAt, idempotencyKey | none |
| MedicationReservationExpired | DISPENSING | kiorly-pharmacy | DispensingReservation | reservationId, pharmacyId | none |
| MedicationSubstitutionApproved | DISPENSING | kiorly-pharmacy | Substitution | substitutionId, pharmacyId, approvedByRole, linesAffected | none |
| MedicationDispensingAuthorized | DISPENSING | kiorly-pharmacy | DispensingReservation | reservationId, pharmacyId | none |
| MedicationPartiallyDispensed | DISPENSING | kiorly-pharmacy | DispensingRecord | dispensingId, pharmacyId, linesDispensed, linesRemaining, dispensedAt | none |
| MedicationFullyDispensed | DISPENSING | kiorly-pharmacy | DispensingRecord | dispensingId, pharmacyId, dispensedAt | DispenseCompleted (co-emit) |
| MedicationDispensingCorrected | DISPENSING | kiorly-pharmacy | DispensingRecord | dispensingId, pharmacyId, correctionId, reasonCode | none |
| MedicationPickupCompleted | FULFILMENT | kiorly-pharmacy | DispensingRecord | dispensingId, pharmacyId, pickedUpAt | none |
| MedicationDeliveryCompleted | FULFILMENT | kiorly-pharmacy | DispensingRecord | dispensingId, pharmacyId, deliveredAt | none |
| MedicationReminderScheduled | FOLLOW_UP | kiorly-clinic | Reminder | reminderPlanId, reminderCount | none |
| PrescriptionRefillRequested | FOLLOW_UP | kiorly-clinic | Refill | refillId, requestedByRole | none |
| PrescriptionRefillAuthorized | FOLLOW_UP | kiorly-clinic | Refill | refillId, newPrescriptionId | none |
| DigitalCertificateExpiring | TRUST | kiorex | Certificate | certificateRef, providerId, expiresAt, daysLeft | none |
| DigitalCertificateRevoked | TRUST | kiorex | Certificate | certificateRef, providerId, revokedAt, reasonCode | none |
| SigningProviderUnavailable | TRUST | kiorex | Provider | providerId, since, circuit | none |
| NationalPrescriptionSubmissionRequested | NATIONAL | kiorex | NationalSubmission | submissionId, gatewayId, attempt | none |
| NationalPrescriptionAcknowledged | NATIONAL | kiorex | NationalSubmission | submissionId, gatewayId, acknowledgedAt | none |
| NationalPrescriptionRejected | NATIONAL | kiorex | NationalSubmission | submissionId, gatewayId, reasonCode | none |

## Consumers (design)

| Consumer | Subscribes to |
|---|---|
| Kiorly Pharmacy | Shared, Revoked, Superseded, Expired, RefillAuthorized |
| Kiorly Clinic | the Pharmacy and Dispensing events for the prescriber view, ClarificationRequested, Verification events |
| Platform (verification gateway, ops, analytics) | all, read only |
| Messaging Hub (via signed API, not by subscribing to clinical events) | patient notification triggers only: Shared, Revoked, Expired, Refill*, Reminder*, Certificate* for prescribers |

## Gaps left open

- No producer wiring: Clinic outbox changes belong to WP2 and Pharmacy changes to WP5. Until they merge, nothing emits these events.
- Existing events still carry richer payloads (`PrescriptionIssued` has items and prescriber details under a consent token). Reducing them is a separate reviewed major, not part of this additive release.
