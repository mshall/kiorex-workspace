# ADR-080: Lab report revocation events, maker-checker on revoke, structured results to a consenting vault

**Status: Implemented in kiorly-lab on 30 Nov 2026 (not deployed); closes the known limits of ADR-064.** Contracts 1.17.0 (`LabReportRevoked`, `LabStructuredResultsShared`).

## Decision
1. **Revocation reaches consumers.** Revoking a report version enqueues `LabReportRevoked` through the transactional outbox in the same transaction (deterministic event id `evt_labrevoke_<version id>`, so a replay collapses). The payload has ids, the opaque patient reference and a **closed** `reasonCode` (`WRONG_PATIENT`, `WRONG_DOCUMENT`, `CLERICAL_ERROR`, `OTHER`). The free-text reason stays on the verification row and is never copied into the event, the audit meta or the public answer. Standalone tenants write no outbox row (the outbox already validates and then drops the event).
2. **Maker-checker.** Tenant setting `reportRevokeApproval` (null, `REQUIRE_SECOND_SIGNATORY`, `SINGLE_SIGNATORY`). Default (null): two-person when the lab has two or more **active** signatories (role AUTHORIZED_SIGNATORY or LAB_DIRECTOR with a licence number), otherwise one signatory revokes alone and the row records `revokeException = true`. `REQUIRE_SECOND_SIGNATORY` with fewer than two signatories degrades to the same flagged single revoke, so a wrong-patient report can never become irrevocable. `SINGLE_SIGNATORY` is an explicit owner/director choice and is flagged whenever a second person existed. In two-person mode a signatory *requests* (`ReportRevocationRequest`, one pending per version by a partial unique index), a **different** authorised signatory *approves* (the requester cannot, and a database check refuses `APPROVED` where `decidedBy = requestedBy`), or rejects/withdraws. Request, approval and execution are three audit entries. The pure rule is `release/revoke-policy.ts` (unit tested).
3. **Structured results.** On release, if the release channels include `KIOREX_VAULT`, the order consents to that channel **and** the vault gave a consent reference (new `LabOrder.vaultConsentToken`, set at order creation or by the consent endpoint, cleared when the vault channel is not consented), the Lab enqueues `LabStructuredResultsShared`. Values travel only in this event; `LabResultReleased` keeps carrying none. Original value (a JSON number for numeric results, never rounded), original unit, original interval, flag, method (instrument model or name), performing lab (organisation and branch) and the `verifyRef` are preserved. Without a consent reference nothing is sent and `report.structured_not_shared` is audited.

## Alternatives rejected
- A consent token derived by the Lab: the vault would not recognise it; inventing one would pretend a consent exists.
- Always requiring a second signatory: a single-signatory lab could not correct a wrong-patient report.
- Putting the closed reason on the public page: the page stays status-only (patient safety wording is NH-LB-051).

## Consequences
- Existing single-step callers of `POST /reports/:id/revoke` now get `PENDING_APPROVAL` in labs with two signatories. The response carries `status`.
- Consumers (Kiorex vault, Clinic imports, shared portal) must implement `LabReportRevoked`; until they do the event is delivered and ignored (tracked in `_docs/lab/LAB_CONTINUATION.md`).
- The vault consent reference is an opaque string the Kiorex side must issue; until it does, structured sharing stays off.

## Evidence
`apps/api/test/report-revocation.e2e.test.ts` (6 tests), `release/revoke-policy.node.test.ts` (3), updated `report-verification.e2e.test.ts`; Playwright `apps/web/e2e/verify.spec.ts` (14, private stack).

## Amendment 1 (3 Dec 2026): structured values to the ordering Clinic on the direct path (founder decision G-XP-05)

**Status: Implemented in kiorly-lab (not deployed; behind the existing opt-in `LAB_CLINIC_EVENTS=on`, which stays off by default). Contracts 1.34.0 (additive).**

**Decision.** The ordering doctor gets the same data on both paths. On the Kiorex relay path, Kiorex already forwards `LabStructuredResultsShared` to the ordering Clinic (`CLINIC_FORWARDED` in the platform relay). A Clinic (or Nurse) that orders **directly** from the Lab now receives the structured values too, under the consent `KIORLY_CLINIC_IMPORT` (or `KIORLY_NURSE_IMPORT`), not under the vault consent.

**Rationale.** With values only on the relay path, a doctor who ordered directly saw the report link and version but not trendable values. The same doctor would see different data depending on how the order was routed. The patient's release consent to the ordering Clinic already covers the report itself; the values are the same clinical content in a structured form.

**Rules.**
1. **Its own copy.** The Clinic gets its own `LabStructuredResultsShared`. Event id `evt_labstructc_<report version id>`; there is no Kiorex row. The vault copy (`evt_labstruct_<id>`, scope `KIOREX_VAULT`) is unchanged and still needs the vault consent and the vault-issued token.
2. **Consent evidence.**
   - `consentEvidence.channel` and `consentEvidence.scope` name the import channel. Contracts 1.34.0 adds `KIORLY_CLINIC_IMPORT` and `KIORLY_NURSE_IMPORT` to `scope`.
   - `consentToken` is the opaque id of the release record for that channel.
   - The copy is written only when that release record exists and the order still lists the channel. It is checked again at dispatch: a withdrawal before delivery suppresses the row and audits it (`outbox.suppressed_no_consent`).
3. **Corrections replace values.** Each released version sends its own copy, with `reportVersion` as the sequence. The consumer keeps the values of the highest version only, so a correction's values supersede the old ones, never add to them. Per order, the outbox sends `LabResultReleased` vN, then `LabStructuredResultsShared` vN, then `LabReportCorrected` vN. `LabReportRevoked` withdraws the values of that version.
4. **Same gates as G-P0-01 direct delivery.** These all apply:
   - `LAB_CLINIC_EVENTS=on`;
   - an active KIORLY_CLINIC or KIORLY_NURSE client that placed the order and configured a callback;
   - the tenant is not STANDALONE.

   The copy carries `labOrderId` (the Clinic's own order id). It carries no identity data: `patientRef` is the Clinic's opaque reference.
5. **No other change.** Values never travel in any other event, and nothing is logged with values.

**Consequences.**
- The Clinic consumer must accept `LabStructuredResultsShared` on `/marketplace/v1/lab-order-documents/events`. It must accept only the scope that names its own channel, and replace values by `reportVersion`. This is the close-clinic consumer work.
- DPO: confirm the patient-facing consent text for `KIORLY_CLINIC_IMPORT` covers values to the ordering Clinic (Launch Preparation Guide 19.5).

**Evidence.** kiorly-lab `7ae7fb8`, `apps/api/test/g-p0-01-lab-events.e2e.test.ts`, two G-XP-05 tests:
- v1 values, then the corrected v2 values replace them, in order;
- Kiorex gets no copy without vault consent;
- the copy is idempotent;
- withdrawn consent suppresses it and audits it;
- there is no copy without the clinic channel or with the flag off.

Contracts `51d8ee0` (1.34.0), `test/lab-1.34.test.ts`.
