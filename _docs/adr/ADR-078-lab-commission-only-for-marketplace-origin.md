

**Status: Proposed (30 Nov 2026), built behind default-off flags; not deployed, not clinically or legally validated.**

## Context

L-02, L-P1-7: only a booking found and made on the Kiorex marketplace may carry the marketplace commission; storefront and standalone orders are exempt.

## Decision

`LabBooking.origin` (MARKETPLACE default, STOREFRONT, STANDALONE) set by trusted server code only; the patient body cannot carry it. `labFeeMinor` returns 0 for any other or unknown origin and applies to the test subtotal, never the collection fee. The rate snapshot is taken only for marketplace bookings. The settlement statement gains additive `labBookings[].lines`: TESTS, HOME_COLLECTION_FEE, MARKETPLACE_FEE, and REFERENCE_LAB with no invented amount (the referral price is between labs). Refund and duplicate payment or release callbacks stay idempotent (tested).

## Alternatives

Charge all Kiorex-routed orders (rejected by the founder rule).

## Consequences

No storefront route exists yet that sets a non-marketplace origin; the rule and tests are ready for it.
