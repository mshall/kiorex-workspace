# Patient acquisition and claim qualification (V4.2 FINAL) — 9 Dec 2026

**Decision: NO-GO for invitations (counsel, templates, flags). Claim journey LOCAL_E2E-level on the platform: API with a real Postgres plus web component tests; no browser-to-browser run and nothing deployed.** `patients.marketplace_acquisition` and `kiorex.patient_acquisition_activation` stay OFF (launch-locked). No message is ever sent.

Marketplace activation, commercial attribution, identity linking and clinical access are separate: redemption always returns `clinicalAccessGranted: false` and grants no chart, FHIR or provider API access.

## Found and fixed in this pass
| Defect | Fix |
|---|---|
| The Kiorex activation page never called redeem (journey DISCONNECTED) | signed-in step: choose self or dependant, consent, preview, confirm; AR/EN |
| A claim with no recipient was a bearer link | redeem refuses unbound claims (`ACTIVATION_UNBOUND`); Clinic mints none without a phone |
| Clinic took provider name and org reference from the browser | derived from the signed-in tenant (Clinic branch, see below) |
| Provider revoke sent the claim signing secret as a header | HMAC over the jti, constant-time compare |
| jti built from tenant prefix + millisecond (collision) | random UUID |
| No delegation | guardian may redeem for a live dependant; one active link per (subject, org, person) in the database |
| No withdrawal by the person | list own links, revoke own link; the spent claim stays unusable |

## Requirements
| Requirement | Control | Status |
|---|---|---|
| Intended-patient binding | verified phone hash, fail closed | IMPLEMENTED_UNVERIFIED |
| Consent | server-side `MARKETPLACE_PROCESSING`, never client-supplied | IMPLEMENTED_UNVERIFIED |
| Expiry | signed `exp` | IMPLEMENTED_UNVERIFIED |
| Revocation | provider (signed) and person; race with redeem handled by unique jti | IMPLEMENTED_UNVERIFIED |
| Single use / duplicates | unique jti; partial unique index | IMPLEMENTED_UNVERIFIED (real-DB concurrency test) |
| Delegation | `Dependant.guardianSub`, expiry respected | IMPLEMENTED_UNVERIFIED |
| No auto accounts for imported patients | migration commit paths never call acquisition; redeem never creates a Passport account | IMPLEMENTED_UNVERIFIED (code review; no dedicated test) |
| Identity matching | consumed from `@kiorex/patient-identity` / EMPI (v41-identity); not changed here | n/a |

## Tests (synthetic data)
- `patient-acquisition-redemption.int.spec.ts` (real Postgres): unbound/wrong/missing phone, guardian vs stranger vs aged-out dependant, self-revoke by another person refused, signature required, concurrency.
- `patient-acquisition.unit.spec.ts`, `activation-redeem.test.tsx` (consent gating, dependant, wrong-phone message, axe, AR/EN key parity).
- Clinic acquisition node tests: bound claim, unique jti, no phone no claim.

## Open
- **Clinic branch `v42/acquisition-binding` is NOT on `main` or `kiorex`** (a push to `main` deploys the live pilot; founder approval needed). Until it merges, a Clinic-minted claim carries the browser-supplied org values, and Clinic's old revoke header is refused by the new platform (local cancel still stands; flag is OFF so nothing is live).
- Pharmacy, Lab, Dental, Radiology: evaluate-only adapters, no invite or claim flow (MISSING).
- No QR/desk claim flow beyond the activation link; no funnel analytics; no delivery channel (counsel, Meta templates).
- A guardian link and the dependant's later adult account are not reconciled.
