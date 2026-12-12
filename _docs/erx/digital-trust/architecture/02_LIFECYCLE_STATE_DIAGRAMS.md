# Prescription lifecycle state diagrams

Source of truth: `kiorly-erx-core` 0.5.0 `src/machines.ts` (WP2, PR 1; legacy repo and package names are migration debt). FIXTURE_TESTED there. Clinic uses these through the OFF flags `ERX_DOCTOR_SIGNING` and `ERX_LIFECYCLE_V2`. If code and this page disagree, code wins; fix the page.

The model is four machines folded into 15 visible statuses by `deriveStatus`:
`DRAFT, CLINICAL_REVIEW_REQUIRED, READY_FOR_SIGNATURE, SIGNATURE_PENDING, SIGNATURE_FAILED, SIGNED, ISSUED, DISPENSING_IN_PROGRESS, PARTIALLY_DISPENSED, FULLY_DISPENSED, EXPIRED, CANCELLED, REVOKED, SUPERSEDED, REJECTED`.

## Signing machine

```mermaid
stateDiagram-v2
  [*] --> DRAFT
  DRAFT --> CLINICAL_REVIEW_REQUIRED: FLAG_REVIEW (doctor, system)
  CLINICAL_REVIEW_REQUIRED --> READY_FOR_SIGNATURE: REVIEW_CLEARED (doctor, strong auth, verified prescriber)
  DRAFT --> READY_FOR_SIGNATURE: MARK_READY (doctor, verified prescriber)
  READY_FOR_SIGNATURE --> DRAFT: EDIT
  CLINICAL_REVIEW_REQUIRED --> DRAFT: EDIT
  SIGNATURE_FAILED --> DRAFT: EDIT
  READY_FOR_SIGNATURE --> SIGNATURE_PENDING: REQUEST_SIGNATURE (doctor, strong auth, hash and session bound)
  SIGNATURE_FAILED --> SIGNATURE_PENDING: REQUEST_SIGNATURE (retry)
  SIGNATURE_PENDING --> SIGNED: SIGN_CONFIRMED (provider or system, verified evidence, same hash and session)
  SIGNATURE_PENDING --> SIGNATURE_FAILED: SIGN_FAILED or SIGN_TIMEOUT
```

A provider error, timeout or lost response can only reach SIGNATURE_FAILED or leave the session pending (`UNKNOWN_OUTCOME`, reconciled later with verified matching evidence before expiry). It never reaches SIGNED.

## Validity machine

```mermaid
stateDiagram-v2
  [*] --> NOT_ISSUED
  NOT_ISSUED --> ISSUED: ISSUE (doctor, system; verified prescriber)
  NOT_ISSUED --> CANCELLED: CANCEL (doctor)
  NOT_ISSUED --> REJECTED: REJECT (policy, doctor; reason)
  ISSUED --> CANCELLED: CANCEL (doctor; reason)
  ISSUED --> REVOKED: REVOKE (doctor, policy; reason)
  ISSUED --> SUPERSEDED: SUPERSEDE (doctor; strong auth; replacement ref)
  ISSUED --> EXPIRED: EXPIRE (system; clock passed in)
  ISSUED --> REJECTED: REJECT (policy; reason)
```

Signed content is immutable after issue. A change is a new prescription that supersedes the old one. Revoke, cancel and expiry never erase dispensing history. Supersede is refused after any dispense; a fully dispensed prescription cannot be cancelled, revoked or expired.

## Dispensing machine

```mermaid
stateDiagram-v2
  [*] --> NONE
  NONE --> IN_PROGRESS: DISPENSE_START (pharmacist verified, entitlement ref)
  PARTIAL --> IN_PROGRESS: DISPENSE_START
  IN_PROGRESS --> PARTIAL: DISPENSE_COMMIT_PARTIAL
  IN_PROGRESS --> FULL: DISPENSE_COMMIT_FULL
  IN_PROGRESS --> NONE: DISPENSE_ABORT (pharmacist, system)
```

One reservation at a time per prescription in this library. The cross-pharmacy ledger that issues the entitlement reference is PLANNED (WP5). No dispensing after revoke or expiry.

## Fulfilment machine

```mermaid
stateDiagram-v2
  [*] --> NONE
  NONE --> REQUESTED: FULFIL_REQUEST (patient)
  DECLINED --> REQUESTED
  CANCELLED --> REQUESTED
  REQUESTED --> ACCEPTED: FULFIL_ACCEPT (pharmacist)
  REQUESTED --> DECLINED: FULFIL_DECLINE (reason)
  ACCEPTED --> READY: FULFIL_READY
  READY --> OUT_FOR_DELIVERY: FULFIL_DISPATCH (pharmacist, delivery; policy permits delivery)
  OUT_FOR_DELIVERY --> READY: FULFIL_DELIVERY_FAILED (reason)
  READY --> HANDED_OVER: FULFIL_HANDOVER
  OUT_FOR_DELIVERY --> HANDED_OVER: FULFIL_HANDOVER
  REQUESTED --> CANCELLED: FULFIL_CANCEL (patient, pharmacist)
  ACCEPTED --> CANCELLED: FULFIL_CANCEL
  READY --> CANCELLED: FULFIL_CANCEL
```

## Who may raise what

`transitionOwnership()` exports the table. Doctors own signing and most validity events; pharmacists own dispensing and fulfilment decisions; patients own fulfilment requests; the signing provider (or system acting on verified evidence) owns SIGN_CONFIRMED; policy may revoke or reject. **AI, ADMIN and OPS own nothing**; AI gets its own refusal code `AI_NOT_PERMITTED`.

## Mapping to the legacy eight-state machine

`fromLegacyState`, `toLegacyState` and `legacyEventToRxEvents` keep today's Clinic and Pharmacy views working; a test walks every old (state, event) pair. The old machine has no REJECTED, so the new REJECTED shows as CANCELLED in the legacy view.
