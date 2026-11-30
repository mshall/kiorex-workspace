# ADR-094: Clinic lab-order follow-ups: telemedicine orders, outside orders, restricted-test admin, order PDF

**Status: Proposed (30 Nov 2026). Engineering decisions inside the founder's existing fail-safe defaults; the items marked NH in `clinics-management/Docs/KIORLY_NEEDS_HUMAN.md` (NH-LBO-8 to 12) are still open.**

## Context
L-P1-1 (ADR-086) left four things open in the Clinic: orders from a video visit, orders that come from outside the Clinic (a patient's upload, an outside doctor), an admin screen for the restricted-test list, and a printable order. Each of them touches the same safety properties as an in-person order: only a verified prescriber orders, the patient consented, the issued content is immutable and hashed, and the platform never calls its attestation a legal signature.

## Decision
1. **Telemedicine is the same order, not a second kind.** The visit is resolved from the database (appointment, telehealth session, encounter), never from the request. Only the visit's doctor or a supervisor orders, and only during the session or up to 72 hours after an ended session both sides attended. The plain draft route cannot be used to avoid this. Issue, amend, consent, restricted tests, duplicates and the snapshot are one code path; the snapshot records `visit` for these orders only, so in-person digests do not change.
2. **An outside order is a record, not an order.** `ExternalLabOrder` is UNVERIFIED by a database CHECK, has no snapshot, no verification token and no outbox event, and nothing in the Clinic sends it to a lab. A Clinic doctor can adopt it, which creates an ordinary draft that must pass the ordinary gate when issued; the issued snapshot says `derivedFrom ... UNVERIFIED` in every version and the prescriber is always the Clinic doctor. This is the Clinic's reading of "routed only through the existing external-order path". Kiorex's own partner intake remains the path for patients who are not Clinic patients.
3. **External-doctor intake is fail-closed twice.** A partner key (`LAB_INTAKE_PARTNERS`, bound to one organisation, HMAC over the raw body, one-time nonce, 5 minute skew, per-address failure budget, per-key rate limit, one uniform 401) and a one-time patient code (hash only stored, uniform 404). The doctor's name and licence number are required and never verified.
4. **The patient upload is relayed by the signed marketplace client** (Kiorex), not a new patient login in the Clinic. The bytes decide the file type, 5 MB, SHA-256, rate limited, idempotent.
5. **Restricted-test admin loosens only through the owner.** Administrators may add blocks; ALLOW rules and switching off a block need the organisation owner, a reason, and are audited. The prescriber gate mode is shown and stays a platform setting.
6. **The order PDF prints the issued snapshot, its full digest and a QR to the public check page,** with the sentence "Attested by the platform at issue. This is not a legal signature." The QR token is derived from a server secret per snapshot so it is stored hashed and revoked with the order; no secret means no PDF.

## Alternatives
- A separate "telemedicine order" type with its own gate: rejected, two gates drift apart.
- Letting an outside order be issued to a lab as an external-doctor `LabOrderIssued`: rejected, the contract says the issuer must be a verified practitioner and the Clinic cannot verify an outside one.
- A new patient login in the Clinic for uploads: rejected for now, the Kiorex relay already carries the patient's identity and consent.
- A random token per PDF print: rejected, every print would mint a token that has to be tracked and revoked.

## Consequences
- Nothing new reaches a lab without a verified Clinic doctor putting their own name on it.
- Operators must provision `LAB_INTAKE_PARTNERS` and `LAB_PDF_TOKEN_SECRET` (or `JWT_SECRET`) before those features work; unset means refused, not open.
- Patient-uploaded documents are PHI files with no retention rule yet (NH-LBO-9). Arabic text is machine drafted (NH-LBO-12).
- A web inbox for outside orders is not built; staff use the API until it is.
