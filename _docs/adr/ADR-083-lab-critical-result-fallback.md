# ADR-083: Critical-result fallback (on-call contacts, manual escalation, outage record, failed-delivery handling)

**Status: Implemented in kiorly-lab on 30 Nov 2026 (not deployed).** Backlog L-P0-5, decision D-L06. Lives in `modules/critical`, a safety-path context (ADR-025): no flag, no plan check, no payment state, no AI input.

## Decision
1. **On-call contacts** (`OnCallContact`): name, role, phone and/or staff id, channels (SMS, WhatsApp, push, voice), the escalation `level` from which the person is alerted (0 with the first alert, 1 or 2 on escalation), optional UTC schedule (days, hours, wrapping midnight; pure `isOnCallNow`). They are alerted **in addition to** the existing chain (ordering clinician, lab director, owner), which is unchanged: with no contact configured the behaviour is exactly the old one (D-L06 default applied).
2. **Failed delivery**: the existing sweep also scans critical notifications that ended FAILED, writes one `CriticalDeliveryIssue` per attempt, and alerts the on-call contacts through their own channels at once, skipping channels that already failed for the alert (no retry loop; a notice about a failure is not itself chased). An issue stays open until a person records a manual escalation for the alert.
3. **Manual escalation** (`CriticalManualEscalation`, append-only by trigger): method (phone call, in person, manual SMS, other), outcome (reached, not reached, left message), optional contact, note. Recording one does **not** acknowledge the alert: a read-back acknowledgement by an authorised person is still required. `POST /critical-alerts/:id/escalate-now` (director, owner, supervisor) escalates one level immediately with the same code path as the timer.
4. **Outage fallback record** (`CriticalOutage`): a lab declares that automatic notifications cannot be relied on and writes the procedure it follows. Closing is refused while any critical alert raised during the outage has no manual escalation record, so nothing critical passes in silence.
5. Notifications carry the order number only, never a value (existing KLCRIT03 guard, covered by a test).

## Not done / needs people
Who is actually on the chain, per-test acknowledgement windows and the telephone fallback owner are NH-LB-006 / D-L06. No voice provider exists (VOICE is the in-app mock inbox).

## Evidence
`test/critical-oncall.e2e.test.ts` (5 tests incl. a LITE lab and a static check that the fallback code reads no plan, payment, flag or AI state), `critical/on-call.node.test.ts` (4).
