# ADR-088: Lab-side intake of electronic lab orders, immutable versions, reflex authorisation

**Status: Implemented in kiorly-lab on 30 Nov 2026 (not deployed).** Backlog L-P1-1 (lab half), contracts 1.17.0 `LabOrderIssued`, `LabOrderCancelled`, `LabOrderSuperseded`; counterpart of the issuer-side ADR on Kiorex telemedicine and external doctors.

## Decision
1. **Intake**: `POST /integration/v1/lab-order-events` (HMAC, same client keys; Kiorly Clinic and Kiorex clients only; standalone labs refuse integration traffic). The body is the event envelope, validated with the contract schemas, deduplicated by event id.
2. **Immutable versions** (`ElectronicLabOrder`, database trigger): each `(orgId, labOrderId)` is stored once; a re-send with the same digest is idempotent, with a different digest it is `409 DIGEST_CONFLICT`. Only status and link columns can move. The consent token is stored as a hash only.
3. **Fail closed**: a prescriber whose licence the issuer did not mark verified, an issue time in the future, or a version number that does not match the id is stored as REJECTED with the reason and can never be accepted; an order past `validUntil` is EXPIRED. The Lab cannot recompute the issuer's canonical digest (that format is the issuer's), so it relies on those checks plus immutability; this is stated, not hidden. Trust level is shown as given; PLATFORM_ATTESTED reads "not a legally recognised signature" (D-L04 default).
4. **A distinct source**: accepting an order creates a `LabOrder` with source `ELECTRONIC_LAB_ORDER` (not a patient booking, not marketplace: no acquisition block, no `LabOrderCreated` event to Kiorex, no commission path). The issuer is the referring doctor (this also satisfies referral-only policy rules), the opaque patient reference becomes the patient's external id so results return under it.
5. **Nothing chargeable starts by itself**: intake creates no lab order. A person accepts it for a patient who presents (two identifiers), and only the listed tests are created; unmatched tests must be mapped by a person (`testMap`), never guessed.
6. **Cancel / supersede**: a cancel closes an available order and, for an accepted one, stops tests not yet started while started work and released results stay (correction workflow). A newer version closes the older; events arriving out of order are applied when the order arrives; the amendment diff is shown and applying it removes only tests not started. **Added tests are never created automatically.**
7. **Reflex** (`ReflexAuthorisation`): for an electronic order, adding any test beyond it is refused unless an approved authorisation exists for exactly that test: a request stating the patient was told about the charge, approved by a different authorised signatory (also a database check). Walk-in orders are unaffected.
8. **Duplicates**: same patient reference and same test set from a different order within 24 h is flagged and needs `confirmNotDuplicate`.
9. A released report moves the order to FULFILLED.

## Not done
The issuer side (Clinic, Kiorex) is other repositories. Lab-to-Kiorex status events for electronic orders (accepted, fulfilled) need a contract addition. The home collection mode of an order is not carried into a Lab home booking (the patient books collection separately).

## Evidence
`apps/api/test/electronic-orders.e2e.test.ts` (8 tests), full suites in `_docs/lab/LAB_CONTINUATION.md`.
