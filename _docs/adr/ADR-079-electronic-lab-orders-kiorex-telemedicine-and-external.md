

**Status: Proposed (30 Nov 2026), built behind default-off flags; not deployed, not clinically or legally validated.**

## Context

L-04, L-26..L-30. Contracts 1.17.0: `LabOrderIssued/Cancelled/Superseded`. eRx pattern: immutable hashed snapshot, fail-closed prescriber gate.

## Decision

`LabOrder` rows are immutable per (labOrderId, version) with a canonical SHA-256 digest; an amend supersedes the old version, an identical re-send is idempotent. Issuers: a Kiorex video-visit doctor through Kiorly Clinic (product-key HMAC, booking must carry a telehealth block, provider LIVE, prescriber id equals the booking doctor, licence VERIFIED, physician or dentist) and an external doctor (partner HMAC from `LAB_INTAKE_PARTNERS`, single-use nonces, the patient's 24 h signed claim code instead of an account id, marketplace consent required). All fail closed and sit behind `kiorex.lab_orders` / `kiorex.lab_order_intake`. The patient picks the lab; a booking linked to an order must contain exactly the ordered tests, once, while the order is ISSUED and unexpired; nothing chargeable starts automatically. A released result marks the order FULFILLED and exposes a follow-up consult link; a dead booking frees the order. FHIR R4 ServiceRequest is a documented mapping only, not conformance tested.

## Alternatives

Let the doctor pick the lab (rejected: patient choice).

## Consequences

Open contract gap: Lab `InboundLabOrder` is additionalProperties:false and has no field for the order id or digest, so the Lab cannot yet verify the order; Kiorex therefore does not send it. Needs a Lab contract addition (see LAB_CONTINUATION).
