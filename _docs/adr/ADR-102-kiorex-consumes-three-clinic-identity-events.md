# ADR-102: Kiorex consumes three of the fourteen Clinic patient identity events

**Status: Accepted (2 Dec 2026).** Closes the Kiorex side of gap G-P1-07. Code: `kiorex-platform` `apps/api/src/patient/identity-link-events.service.ts`, route `apps/api/src/webhooks/webhooks.service.ts`, tests `apps/api/test/patient-identity-events.int.spec.ts`.

## Context

Contracts 1.21.0 added fourteen patient identity events produced by Kiorly Clinic (registration started, completed and failed; identity created, verified, matched, conflict detected and merged; profile updated; record linked; consent granted and revoked; relationship created; migration completed). The Kiorex webhook route acknowledged all fourteen with an explicit case and did nothing (the audit called this "acknowledged without behaviour").

A Kiorex account reaches a Clinic patient only through `KiorlyPatientLink` (Kiorex subject, clinic, opaque Clinic patient id). Every relay into the patient vault (visit summaries, prescriptions and eRx, lab results and orders, radiology referrals and reports, wallet values, continuity prompts) reads links in status `LINKED` only. Kiorex never stores Clinic identity details, and the Passport keeps its own consented registration.

## Decision

1. **Consumed (behaviour):**
   - `PatientIdentityMerged`: the merged patient's links in clinics of the event's organisation follow the survivor. If the survivor is already linked to the same Kiorex account, the duplicate link is removed. If it is linked to a **different** Kiorex account, nothing is merged by a machine: the merged link moves to `MERGE_REVIEW` (no data flows to it) and an audit row is written.
   - `PatientConsentRevoked` and `PatientConsentGranted` for purpose `MARKETPLACE_SHARING` (the Clinic purpose that governs sharing with Kiorex): revoke moves the link to `CONSENT_REVOKED`, which stops every relay at once; a later grant restores `LINKED`. Ordered by the envelope `occurredAt` (`KiorlyPatientLink.statusChangedAt`), so a late, older event never undoes a newer decision. A grant never re-opens `STALE`, `CONFLICT_REVIEW` or `MERGE_REVIEW`. Other purposes are not a sharing decision and are ignored.
   - Scope: only links of clinics owned by the event's organisation (`Provider.tenantId`). Only an event that matches its contract is acted on; an off-contract event is acknowledged, its data is neither stored nor used.
2. **Not consumed (11 events):** registration started, completed and failed; identity created, verified, matched and conflict detected; profile updated; record linked; relationship created; migration completed. They describe the Clinic's own registry and carry nothing Kiorex must act on: Kiorex links by its own booking-time evidence and never mirrors a Clinic identity. The explicit acknowledgement cases are removed; these types fall to the route's default (acknowledged, receipt kept minimal by the existing contract check). No contract change.

## Alternatives

- Keep acknowledging all fourteen without behaviour: leaves vault copies flowing after a Clinic merge or a sharing revocation (privacy exposure, gap G-P0-02 on the consumer side).
- Mirror the Clinic identity registry into Kiorex: duplicates the patient identity engine (E10) and stores identity details Kiorex does not need. Rejected.
- Auto-merge two Kiorex accounts when the Clinic merges two patients: a machine decision across two people's accounts. Rejected; review instead.

## Consequences

- Revocation stops new data; copies already in a patient's vault stay with the patient (the vault is the patient's own record). Withdrawing them would need a separate decision and counsel.
- The Clinic does not yet emit `PatientConsentRevoked` (G-P0-02); the Kiorex consumer is ready and tested against the 1.21.0 schema.
- `MERGE_REVIEW` links need an ops review screen (not built here; visible in the link table and the audit log).
- Feature flag: none. The behaviour only narrows data flow (fail-safe), so it is not a capability to switch off (ADR-025: safety controls are never flags).
