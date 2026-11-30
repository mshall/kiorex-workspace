# ADR-092: Laboratory integration 1.18.0: Kiorex relays between Clinic and Lab, the Lab verifies, nothing is broadcast

**Status: Proposed (30 Nov 2026).** Founder review needed for the three flagged choices below. Nothing deployed.

## Context
The four Wave 1 streams (Lab core, Clinic electronic lab orders, Kiorex diagnostics and wallet, contracts 1.17.0) each ended with a list of what the others had to do. Read together: the Clinic's `LabOrderIssued` reached nobody, the Lab could not verify an order, the Lab's status events did not say which Clinic order they belonged to, Kiorex booked orders at the lab without the order, structured results had no vault consent reference and no consent evidence, a doctor's acknowledgement of a critical result had no contract event and no route to the lab, the Lab never told Kiorex a facility's verification state, and the ops facility queue was read-only.

## Decision
1. **Contracts 1.18.0 (additive, ids and closed codes only).** `electronicOrder {labOrderId, version, digestSha256}` and `vaultConsentToken` on `InboundLabOrder`; `turnaroundHours` and `coordinatedWith` per test on the listing; `labOrderId` on `LabOrderStatusChanged`; `consentEvidence` on `LabStructuredResultsShared`; event `LabCriticalAcknowledged`; `POST /lab/facility-records`; `POST /integration/v1/critical-acknowledgements`.
2. **The Lab verifies, Kiorex carries.** Kiorex stores a Clinic order only for a LINKED patient and only with `kiorex.lab_orders` on, hands it to the laboratory only when the patient books it there, with the issuer's own envelope and digest, and names it on the booking. The Lab refuses (nothing created) when the order was not received, the digest or version differs, or it is expired, cancelled, superseded, rejected or already used. A refusal refuses the booking and the payment is refunded.
3. **Events go back to the issuing Clinic only**, with the Clinic's own order id and without the Kiorex subject. An external doctor's order is never forwarded to a Clinic. An unreachable Clinic fails the webhook so the lab retries; a definitive 404 is not retried.
4. **Critical acknowledgement is fail safe.** It is acknowledged at the lab only when the alert belongs to the organisation and the order matches; anything else is not acknowledged and the lab keeps escalating.
5. **Facility state is mirrored, not decided, by Kiorex.** The Lab posts it through its outbox (retried, never dropped) on every decision; ops decisions are proposed by one ops user and confirmed by a different one, then sent to the Lab, which applies its own maker-checker (ADR-087).
6. **First writer wins.** A Clinic `LabOrderIssued` for an order Kiorex already holds (through the telemedicine route) is not overwritten.

## Flagged for the founder
- `kiorex.lab_orders` depends on `kiorex.telemedicine` in the flag catalogue, so Clinic-issued orders need both on. Kept (launch flags are the founder's); it may be the wrong dependency for Clinic-only use.
- The Lab emits `LabCriticalEscalated` only from level 1, so the ordering doctor hears of a critical result after the first acknowledgement window, not at once. Changing that is a contract change (level 0) and a safety-rule decision.
- The Lab's `LabCriticalAcknowledged` is consumed, not emitted: a lab-side acknowledgement is by a lab person, not the doctor.

## Alternatives
Kiorex re-computing and re-signing orders (rejected: the digest is the issuer's); broadcasting orders to every connected lab (rejected: privacy, and a patient chooses the lab); letting ops edit the facility record in Kiorex (rejected: ADR-077/087, decisions stay in the Lab).

## Consequences
Eight new routes or fields, one Kiorex migration (`issuedEnvelopeEnc`, `LabFacilityDecisionRequest`) and one Lab migration (`coordinatedWith`), all additive and ignored by the old code. Not claimed: clinical, legal or regulatory validation, analyzer or device validation, any availability or scale figure.
