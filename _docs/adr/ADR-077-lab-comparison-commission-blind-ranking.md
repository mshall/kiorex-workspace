

**Status: Proposed (30 Nov 2026), built behind default-off flags; not deployed, not clinically or legally validated.**

## Context

L-32..L-35: patients compare labs for the same tests. Commission must never bias the result.

## Decision

`rankLabs` is a pure function whose input type has no commission field and which copies only declared fields. Rule order: complete coverage, clinical suitability, patient choice, lowest total cost (tests + home-collection fee), fastest TAT, fewest visits, sample integrity, then lab id. Unknown TAT or distance ranks after known. No automatic split: a split is offered only as a plan the patient must choose, and refused when specimens need coordinated processing. Accreditation is shown only from a `LabFacilityRecord` that is VERIFIED, unexpired and states an expiry (fed by the Lab verification state through a product-key HMAC feed); otherwise `not verified`. Hours and location are labelled declared. Ratings: honest stub, since the Review model is bound to clinic appointments. Behind `kiorex.lab_compare` (launch-locked) and `kiorex.lab_bookings`. Ops sees a read-only review queue; decisions stay in the Lab maker-checker.

## Alternatives

Rank by margin (forbidden); cross-lab auto-split (rejected).

## Consequences

Tests prove invariance to commission rate, both as a unit property test and through the API at 0, 8 and 90 percent.
