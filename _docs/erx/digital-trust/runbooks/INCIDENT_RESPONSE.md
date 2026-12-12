# Incident response guide

Date 12 Dec 2026. Spec section 53. Written for the e-Prescription and digital trust capabilities. It sits under Kiorly's general security process; it does not replace it. Security findings and incident details are recorded in the private tracker only, never in this public repository.

## Severity

| Level | Examples | Response |
|---|---|---|
| SEV1 | a prescription dispensed that should have been blocked; evidence that a signature was accepted without verification; exposure of patient prescription content; key compromise | start immediately, use the kill switch for the affected scope, named incident lead, founder informed at once |
| SEV2 | provider outage lasting beyond the agreed threshold; ledger inconsistency; wrong verdict shown publicly | respond within the working day, mitigate, communicate to affected clinics |
| SEV3 | single failed sessions, cosmetic verification errors, delayed notices | normal queue |

## Roles
Incident lead; clinical lead (patient safety decisions); security lead; communications owner; scribe. Names and phone numbers are filled in the pilot record (NEEDS_HUMAN), not in this document.

## Steps
1. **Detect and declare.** Anyone may declare. Record time, reporter, what was seen.
2. **Contain.** Use the kill switch (new signing and dispensing off for the scope). Revoke affected tokens. Disable a compromised provider (lifecycle to a non-usable state). Rotate affected secrets through the secret store (a human applies key changes).
3. **Protect patients first.** Decide with the clinical lead whether patients or pharmacies must be contacted, and how, without clinical content in the message. A prescription that may have been dispensed wrongly is a clinical matter before it is a technical one.
4. **Preserve evidence.** Do not edit or delete audit records, sessions, snapshots or events. Export copies with access control.
5. **Investigate.** Use the audit chain, session history, routing decisions and event ids. Identify the first bad record.
6. **Notify.** Regulatory and data-protection notification duties and deadlines are not yet known (register X-08). Counsel decides who is told and when. Do not state or imply that any authority or provider has been informed unless it has.
7. **Recover.** Fix forward; restore from backup only per `DISASTER_RECOVERY.md`. Reconcile sessions and ledger entries afterwards.
8. **Review.** Within five working days: timeline, cause, what detection missed, actions with owners. Update the threat model (private tracker holds the details) and these runbooks.

## Communication rules
No clinical content, no patient names in internal channels. Public statements only from the communications owner. Never claim legal validity or authority approval in incident messages.

## Scenarios with a prepared first move
| Scenario | First move |
|---|---|
| Provider reports compromise | disable provider, kill switch for signing, hold sessions, follow the provider's own process (once an agreement defines it) |
| Doctor account takeover suspected | disable the account, revoke the doctor's enrolment, review prescriptions signed in the window, revoke those not by the doctor |
| Wrong policy applied | roll back to the previous version, list prescriptions pinned to the bad version |
| Public verification page wrong | disable the page route, fix, re-verify with fixtures |
| Dispense after revoke | SEV1; treat as a failure of the guard; stop dispensing for the scope |
