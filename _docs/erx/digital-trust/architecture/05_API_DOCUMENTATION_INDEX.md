# API documentation index

Date 12 Dec 2026. Index only: routes were read from controllers on 12 Dec 2026, but the controller is the authority. Status is for the route's existence, not for production use. No provider or government API is listed because none has been verified.

## Existing, BUILT

| Product | Route | Purpose | Notes |
|---|---|---|---|
| Clinic | `POST /encounters/:id/prescription/print` | render printable PDF with QR | see controller for scope |
| Clinic | `POST /encounters/:id/prescription/send` | send link to patient | see `rx-share.service` |
| Clinic | `GET /encounters/:id/prescription/state` | current snapshot state | |
| Clinic | `POST /encounters/:id/prescription/cancel` | cancel with reason | cannot downgrade REVOKED to CANCELLED |
| Clinic | `POST /encounters/:id/prescription/handoff` | consent-gated hand-off event to Pharmacy | |
| Clinic | `GET /public/rx/verify/:token` and `GET /public/rx/verify/:token/pdf` | public QR verification and PDF | REVOKED and EXPIRED shown only with `ERX_LIFECYCLE_V2` |
| Clinic | `GET /.well-known/kiorex-erx/jwks.json` | public signing keys (legacy path name; 404 while `ERX_JWKS_ENABLED` is off) | |
| Platform | `GET rx/verify?t=` | pharmacist check of a token: validity, clinic id, signed date | no patient data |
| Platform | `POST me/vault/:id/rx-token`, `POST me/vault/:id/rx-token/revoke` | patient mints or revokes Rx tokens | |
| Pharmacy | `/prescriptions` (list, get, balance, validate, reject, refill, transfer-in, transfer-out, paper, manual, partial, refills/due, verification-queue, needs-review) | prescription handling | each route has a `Perm` (`rx.read`, `rx.validate`, `rx.intake`, `rx.refill`, `rx.transfer`) |
| Pharmacy | `/prescribers` | prescriber directory and verification | `prescriber.manage` |

## Services without HTTP routes yet (BUILT, OFF)

Clinic `rx-doctor-signing.service` (enrol, activate, revoke enrolment, open session, authorise, confirm, fail, unknown, expire, cancel, status) and `rx-revocation.service` have no controller. HTTP surface and route-policy audit are PLANNED with WP6 and WP9.

## PLANNED

Verification gateway (professional-level verify, eight verdicts, headers), entitlement ledger (reserve, commit, release, correct), FHIR R4 resources (MedicationRequest, MedicationDispense, DetectedIssue, Provenance, Consent), admin and ops read-only views. These are owned by WP4, WP5, WP8, WP9; this index will gain rows when their PRs merge.

## Events

See `../events/EVENT_CATALOGUE.md` and contracts 1.85.0 (34 new schemas, none carrying patient references or clinical content; no producer emits them yet). Existing `PrescriptionIssued` still carries items; reducing it is a separate major version.

## Library APIs

erx-core 0.5.0: `applyRxEvent`, `deriveStatus`, `transitionOwnership`, `validateRxV2`, `projectRx`, `verifyDocumentBinding`, `openSigningSession` and the session helpers. Engine: `routeSigning`, `runSigningFlow`, `reconcileSession`, `verifyEvidence`, `decidePolicy`, `checkModeEnablement`, `guardCrossBorderTransfer`, `summariseChecks`, `assertRuleSetAllowed`. See each package README.
