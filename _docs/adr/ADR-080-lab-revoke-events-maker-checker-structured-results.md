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
