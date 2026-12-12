# Operations runbooks

Date 12 Dec 2026. Spec section 53. These runbooks describe what operators will do when features are enabled. Today every flag is OFF and the provider is a mock, so several procedures can only be rehearsed in kx-test with synthetic data. Procedures that need a console or an endpoint that does not exist yet are marked PLANNED. Severity and communication rules are in `INCIDENT_RESPONSE.md`.

Common rules: act through audited, role-checked paths; never with shared credentials; never copy prescription content into tickets or chat; use the prescription id only; every manual action gets a reason recorded.

## RB-01 Provider unhealthy or down
Signal: signing sessions end in SIGNATURE_FAILED or stay pending; provider circuit breaker open; alert on session success rate.
1. Confirm in the ops view (PLANNED) or logs which provider and since when.
2. Do not switch the doctor to another provider silently: a different provider means a different certificate, so the router answers ENROLMENT_REQUIRED. Tell doctors the prescription stays pending or can use print fallback where policy allows.
3. Check provider status through the provider's official channel (once one exists).
4. When the provider recovers, run reconciliation for sessions in UNKNOWN_OUTCOME before they expire (`reconcileSession`). A session is SIGNED only with verified matching evidence.
5. Record the timeline for the incident record.

## RB-02 Lost response or unknown signing outcome
1. List sessions in UNKNOWN_OUTCOME older than the alert threshold.
2. Reconcile with the provider by transaction reference (idempotent). Never mark SIGNED by hand.
3. Sessions past expiry become EXPIRED; the doctor starts a new session.

## RB-03 Doctor certificate revoked or expired
1. The provider signals revocation (mechanism UNVERIFIED). The enrolment moves to revoked.
2. Pending sessions for that doctor fail.
3. Decide, with the clinical lead and policy, whether previously issued prescriptions remain valid; revoking an issued prescription is a deliberate doctor or policy action with a reason (`REVOKE`), never an automatic side effect of the engine.
4. Doctor re-enrols (guide: `../guides/DOCTOR_ONBOARDING_GUIDE.md`).

## RB-04 Revoke or cancel a prescription
Doctor-initiated through the product (UI is PLANNED, service is BUILT and OFF). A policy principal may revoke with a closed reason code. Effects: QR and PDF tokens revoked, public page shows REVOKED, pharmacies are told through the existing cancellation event (a distinct revocation event is catalogued but no producer emits it yet), dispensing history is kept. Operators never edit prescription content or status in the database.

## RB-05 Pharmacy reports a conflicting dispense
PLANNED with the entitlement ledger. Until then a prescription can be acted on by more than one pharmacy; mitigation in pilots: one connected pharmacy per prescription.
Later procedure: look up the reservation and commit records by idempotency key; do not edit; use the ledger's correction operation with a reason and second approver.

## RB-06 Suspected signature or document mismatch
Signal: verifier verdict for altered document or structured content mismatch.
1. Treat as a security incident (`INCIDENT_RESPONSE.md`).
2. Do not alter evidence. Preserve the audit chain entries.
3. The pharmacist must not dispense on a failing verdict.

## RB-07 Kill switch
Turns off new signing and new dispensing for a scope (country, organisation or flag scope); reads, verification of existing prescriptions and history continue. Use for any incident where new activity could cause harm. Switching it back needs a second approver and a reason. Test in kx-test monthly.

## RB-08 Policy change
Policy documents have regulatory and commercial parts with separate edit and approve permissions, effective dating and rollback. Procedure: propose, review impact analysis, legal validation (required for production), approve by a different person, schedule. Never edit in place. Prescriptions pin the policy version in force at signing.

## RB-09 Clinical rule or drug data update
Import with provenance (source, version, date). A rule set is allowed in production only with a review record by someone other than the author. Recalls and withdrawals: set the product flags; hard stops appear for new prescriptions and at dispensing. If data is stale or unknown the outcome is UNKNOWN, never "no interactions".

## RB-10 Event backlog or failed delivery
Check the outbox and relay; redeliver is idempotent (consumers dedupe on event id). Never replay by editing payloads.

## RB-11 Mock switches in kx-test
Mock provider scenario switches (`#timeout #down #revoked #expired #untrusted #lostresponse #unverified`) exist only for non-production. Production configuration must refuse mock and sandbox providers; verify after each kx-test promotion rehearsal that the production gate refuses them.

## RB-12 Monthly checks
Kill switch test; restore test of a database copy with synthetic data; review of open items in the dependency register; review of access lists for signing, revoke and policy roles.
