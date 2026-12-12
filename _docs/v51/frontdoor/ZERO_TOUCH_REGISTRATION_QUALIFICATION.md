# Zero-touch registration and digital check-in qualification (V5.1 Parts 8, 40-43)

Labels: **BUILT**, **FIXTURE_TESTED**. Not deployed, not wired to a product screen.

## What exists
`platform/engines/zero-touch-registration.ts` (9 tests, `platform/test/zero-touch-registration.test.ts`). It decides what may happen automatically; the product binds the identity package (`kiorex-patient-identity`) through candidate lists, so no identity logic is duplicated here.

| Situation | Result |
|---|---|
| One strong identifier (verified national ID or passport, Health ID QR, Kiorly Passport) | bind to the existing identity, reuse verified fields, ask only what is still missing |
| Demographic or phone similarity only | **Identity Resolution** case, never a bind and never a merge |
| Two strong identifiers for different people | Identity Resolution (`CONFLICTING_IDENTIFIERS`) |
| Phone shared by several people | Identity Resolution (`SHARED_FAMILY_PHONE`) |
| More than one local record for the person | Identity Resolution (`DUPLICATE_LOCAL_RECORDS`) |
| Revoked consent | Identity Resolution (`REVOKED_CONSENT`), nothing created or shared |
| Minor or person without capacity | guardian evidence required; unverified or expired evidence is refused or escalated |
| Treatment consent missing, or reuse across contexts without data-sharing consent | consent is asked, never assumed |
| OTP only | provisional LOCAL record; an OTP proves control of a contact, not legal identity |
| Kiosk or assisted channel with nothing strong | staffed desk |

`mergesPerformed` is always 0 and `marketplaceAccountRequired` is always false.

Digital check-in (`checkIn`): the presented verified patient must own the appointment; wrong patient, wrong branch, wrong organisation, cancelled, already completed, too early and several appointments the same day all go to a **staffed desk** (never a guess); a repeat check-in is idempotent; the result lists the intake fields still missing.

## Not done
- No screen, API route or mobile flow calls this yet (BUILT only). No kiosk hardware or QR scanner integration.
- Candidate search and assurance come from the identity package; the adapter that feeds them in is a product task.
- Not run against real patients or the live Clinic pilot.
