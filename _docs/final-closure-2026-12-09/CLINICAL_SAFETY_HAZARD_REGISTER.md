# Clinical hazard register v1 (9 Dec 2026)

Engineering draft by the independent qualification workstream. **Not clinically signed off** (needs a named clinical safety officer). Severity and likelihood are pre-control estimates, not incident data. Every control is UNVERIFIED until this workstream re-executes its test. Source: `platform/qualification/hazards.mjs`.

| ID | Area | Hazard | Cause | S | L | Risk | Required control | Verification test | Control status |
|---|---|---|---|---|---|---|---|---|---|
| HZ-04 | identity | Duplicate record hides allergies or history | Failed match across Arabic/Latin spellings | 4 | 4 | 16 | Candidate search across scripts with human review | Recall on injected duplicates at 10k/100k | UNVERIFIED |
| HZ-01 | identity | Record written to the wrong patient | Auto-match on name, phone or demographics | 5 | 3 | 15 | No automatic merge or reuse by demographics; explicit confirmation of two identifiers | Twin/shared-phone/same-name pairs through every write path: no auto-link | UNVERIFIED |
| HZ-03 | identity | Wrong person gains access to a record | Link claim by phone possession or reused token | 5 | 3 | 15 | Identity link never grants clinical access; single-use bound tokens; evidence required | Replay, wrong audience, expired and recycled-phone claim are refused | UNVERIFIED |
| HZ-06 | clinic | Note or order saved to the previously open patient | Stale UI context after switching patients or tabs | 5 | 3 | 15 | Server checks encounter-patient binding on every write | Submit with mismatched patient and encounter ids | UNVERIFIED |
| HZ-08 | clinic | Allergy or interaction missed | Rule data absent or check skipped on an alternate write path | 5 | 3 | 15 | Same safety check on all write paths; unknown is shown as unknown | Allergy conflict via UI, import, offline sync | UNVERIFIED |
| HZ-10 | pharmacy | Wrong drug, strength or form dispensed | Look-alike items, barcode not enforced | 5 | 3 | 15 | Item verification against prescription at dispense | Dispense a different strength: refused without authorised substitution | UNVERIFIED |
| HZ-11 | pharmacy | Expired or recalled stock dispensed | Batch not checked at the till | 5 | 3 | 15 | Server blocks expired/recalled batches inside the stock transaction | Expiry at day boundary; recall during an open sale | UNVERIFIED |
| HZ-14 | lab | Result attached to the wrong patient | Specimen label or accession mix-up | 5 | 3 | 15 | Accession-specimen-order binding checked at result entry and release | Swapped barcodes; release refused | UNVERIFIED |
| HZ-16 | lab | Critical result not acted on | Notification lost or unacknowledged | 5 | 3 | 15 | Durable alert with acknowledgement and escalation | Kill the messaging dependency; alert still raised locally | UNVERIFIED |
| HZ-19 | radiology | Study linked to the wrong patient or order | Typed patient key or reused study identifier | 5 | 3 | 15 | Confirmed patient key enforced on the server; study identity conflicts rejected | Conflicting study identifier and patient | UNVERIFIED |
| HZ-20 | radiology | Safety screening skipped (pregnancy, implant, contrast) | Emergency path or direct API | 5 | 3 | 15 | Server blocks acquisition without screening or recorded override | Start exam without screening | UNVERIFIED |
| HZ-24 | nurse | Unqualified or expired-credential nurse assigned | Eligibility checked at booking only | 5 | 3 | 15 | Re-check at assignment and check-in | Expire credential between booking and visit | UNVERIFIED |
| HZ-33 | platform | Cross-tenant disclosure | Missing tenant predicate | 5 | 3 | 15 | Tenant scoping on every query | Cross-tenant ids on every object route | UNVERIFIED |
| HZ-05 | identity | Revoked or downgraded assurance still trusted | Stale cached assurance level | 4 | 3 | 12 | Server-side evidence with expiry and revocation re-checked at use | Revoke during an in-flight high-assurance action | UNVERIFIED |
| HZ-09 | clinic | Offline draft overwrites newer data | Last-write-wins sync | 4 | 3 | 12 | Version check and explicit conflict | Two devices edit one note offline then sync | UNVERIFIED |
| HZ-12 | pharmacy | Same prescription dispensed twice | Race or replay | 4 | 3 | 12 | Atomic remaining-quantity decrement | 20 concurrent dispenses of one prescription line | UNVERIFIED |
| HZ-17 | lab | Corrected result not seen | Correction overwrites without notice | 4 | 3 | 12 | Versioned report, recipients re-notified | Correct a released report | UNVERIFIED |
| HZ-18 | lab | Wrong reference range or unit | Range chosen without age/sex or unit mismatch | 4 | 3 | 12 | Unit-checked ranges versioned with the result | Paediatric and unit-mismatch fixtures | UNVERIFIED |
| HZ-22 | dental | Procedure on the wrong tooth or surface | Notation confusion | 4 | 3 | 12 | Single notation stored, visual confirmation | FDI/universal fixtures round-trip | UNVERIFIED |
| HZ-23 | dental | Treatment without valid consent | Consent for an older plan version | 4 | 3 | 12 | Consent bound to plan version | Change plan after consent; procedure refused | UNVERIFIED |
| HZ-25 | nurse | Missed home visit unnoticed | No timeout escalation | 4 | 3 | 12 | Escalation job with owner | No check-in past window raises an action | UNVERIFIED |
| HZ-30 | patient | Dependant record visible after delegation revoked | Cached grant | 4 | 3 | 12 | Grant checked per request | Revoke then reuse the same session | UNVERIFIED |
| HZ-31 | patient | Result shown before authorised release | Unreleased rows in patient API | 4 | 3 | 12 | Patient read models include released only | Patient API for draft result | UNVERIFIED |
| HZ-32 | patient | Safety message not delivered | Messaging outage | 4 | 3 | 12 | Durable outbox with retry and local alert | Outage then recovery: exactly-once effect | UNVERIFIED |
| HZ-37 | platform | Arabic/English or RTL rendering reverses dose or value | Bidirectional text mixing digits and units | 4 | 3 | 12 | Isolated numeric runs, tested in both directions | Screenshot checks of dose and range strings in AR | UNVERIFIED |
| HZ-38 | platform | Date or time shifted by a day | Time zone and day-boundary handling | 4 | 3 | 12 | Market time zone for date-only values | Boundary fixtures around midnight Cairo including DST | UNVERIFIED |
| HZ-02 | identity | Two patients merged | Duplicate review error or merge race | 5 | 2 | 10 | Maker-checker merge with lineage and unmerge | Concurrent merge/unmerge; unmerge restores both histories exactly | UNVERIFIED |
| HZ-15 | lab | Unreviewed or QC-failed result released | State machine bypass | 5 | 2 | 10 | Release requires validation and passing QC | Release via API before validation and with failed QC | UNVERIFIED |
| HZ-21 | radiology | Report released without radiologist finalisation or amended silently | Role or state bypass | 5 | 2 | 10 | Finalise permission and immutable versions | Technician release attempt; amend after release | UNVERIFIED |
| HZ-26 | nurse | Medication administered twice | Offline retry duplicates | 5 | 2 | 10 | Idempotent task completion | Replay the completion request | UNVERIFIED |
| HZ-27 | surgical | Surgery proceeds with revoked privilege or consent | Time of check to time of use | 5 | 2 | 10 | Re-check under transaction lock | Revoke concurrently with state transition | UNVERIFIED |
| HZ-29 | surgical | Complication not routed after discharge | No owner for aftercare | 5 | 2 | 10 | Aftercare tasks with escalation | Unacknowledged complication escalates | UNVERIFIED |
| HZ-34 | platform | Safety control switched off by a feature flag | Control wired to a flag | 5 | 2 | 10 | Safety controls are never flags (ADR-025) | Turn each flag off; safety negatives still refuse | UNVERIFIED |
| HZ-35 | platform | Clinical data lost after failure | Backup missing or unrestorable | 5 | 2 | 10 | Backups with tested restore and stated RPO | Restore drill with row and checksum comparison | UNVERIFIED |
| HZ-36 | ai | AI output acted on as clinical decision | Draft not distinguished or auto-applied | 5 | 2 | 10 | AI never authorises; human confirmation; off by default | Direct apply attempt with flag off and on | UNVERIFIED |
| HZ-28 | surgical | Theatre or bed double booked | Concurrent holds | 3 | 3 | 9 | Database-level reservation constraint | Concurrent holds on one slot | UNVERIFIED |
| HZ-07 | clinic | Signed clinical record silently changed | Update in place | 4 | 2 | 8 | Immutable signed versions; addendum only | Direct API update after signing is refused | UNVERIFIED |
| HZ-13 | pharmacy | Prescription-only item sold anonymously | OTC mode not restricted | 4 | 2 | 8 | Anonymous mode limited to OTC on the server | Anonymous sale of a prescription item is refused | UNVERIFIED |
