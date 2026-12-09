// Clinical hazard register v1 (generator keeps JSON and MD identical). Severity 1 (minor) to 5 (death/serious harm);
// likelihood 1 to 5 is the PRE-CONTROL estimate. controlStatus is UNVERIFIED until this workstream re-executes a negative test.
// This is an engineering draft: clinical sign-off by a qualified clinical safety officer is NOT done.
import fs from "node:fs";
const H = (id, area, hazard, cause, severity, likelihood, control, test) => ({ id, area, hazard, cause, severity, likelihood, risk: severity * likelihood, requiredControl: control, verificationTest: test, controlStatus: "UNVERIFIED", clinicalSignOff: "NOT_DONE" });
const rows = [
 H("HZ-01","identity","Record written to the wrong patient","Auto-match on name, phone or demographics",5,3,"No automatic merge or reuse by demographics; explicit confirmation of two identifiers","Twin/shared-phone/same-name pairs through every write path: no auto-link"),
 H("HZ-02","identity","Two patients merged","Duplicate review error or merge race",5,2,"Maker-checker merge with lineage and unmerge","Concurrent merge/unmerge; unmerge restores both histories exactly"),
 H("HZ-03","identity","Wrong person gains access to a record","Link claim by phone possession or reused token",5,3,"Identity link never grants clinical access; single-use bound tokens; evidence required","Replay, wrong audience, expired and recycled-phone claim are refused"),
 H("HZ-04","identity","Duplicate record hides allergies or history","Failed match across Arabic/Latin spellings",4,4,"Candidate search across scripts with human review","Recall on injected duplicates at 10k/100k"),
 H("HZ-05","identity","Revoked or downgraded assurance still trusted","Stale cached assurance level",4,3,"Server-side evidence with expiry and revocation re-checked at use","Revoke during an in-flight high-assurance action"),
 H("HZ-06","clinic","Note or order saved to the previously open patient","Stale UI context after switching patients or tabs",5,3,"Server checks encounter-patient binding on every write","Submit with mismatched patient and encounter ids"),
 H("HZ-07","clinic","Signed clinical record silently changed","Update in place",4,2,"Immutable signed versions; addendum only","Direct API update after signing is refused"),
 H("HZ-08","clinic","Allergy or interaction missed","Rule data absent or check skipped on an alternate write path",5,3,"Same safety check on all write paths; unknown is shown as unknown","Allergy conflict via UI, import, offline sync"),
 H("HZ-09","clinic","Offline draft overwrites newer data","Last-write-wins sync",4,3,"Version check and explicit conflict","Two devices edit one note offline then sync"),
 H("HZ-10","pharmacy","Wrong drug, strength or form dispensed","Look-alike items, barcode not enforced",5,3,"Item verification against prescription at dispense","Dispense a different strength: refused without authorised substitution"),
 H("HZ-11","pharmacy","Expired or recalled stock dispensed","Batch not checked at the till",5,3,"Server blocks expired/recalled batches inside the stock transaction","Expiry at day boundary; recall during an open sale"),
 H("HZ-12","pharmacy","Same prescription dispensed twice","Race or replay",4,3,"Atomic remaining-quantity decrement","20 concurrent dispenses of one prescription line"),
 H("HZ-13","pharmacy","Prescription-only item sold anonymously","OTC mode not restricted",4,2,"Anonymous mode limited to OTC on the server","Anonymous sale of a prescription item is refused"),
 H("HZ-14","lab","Result attached to the wrong patient","Specimen label or accession mix-up",5,3,"Accession-specimen-order binding checked at result entry and release","Swapped barcodes; release refused"),
 H("HZ-15","lab","Unreviewed or QC-failed result released","State machine bypass",5,2,"Release requires validation and passing QC","Release via API before validation and with failed QC"),
 H("HZ-16","lab","Critical result not acted on","Notification lost or unacknowledged",5,3,"Durable alert with acknowledgement and escalation","Kill the messaging dependency; alert still raised locally"),
 H("HZ-17","lab","Corrected result not seen","Correction overwrites without notice",4,3,"Versioned report, recipients re-notified","Correct a released report"),
 H("HZ-18","lab","Wrong reference range or unit","Range chosen without age/sex or unit mismatch",4,3,"Unit-checked ranges versioned with the result","Paediatric and unit-mismatch fixtures"),
 H("HZ-19","radiology","Study linked to the wrong patient or order","Typed patient key or reused study identifier",5,3,"Confirmed patient key enforced on the server; study identity conflicts rejected","Conflicting study identifier and patient"),
 H("HZ-20","radiology","Safety screening skipped (pregnancy, implant, contrast)","Emergency path or direct API",5,3,"Server blocks acquisition without screening or recorded override","Start exam without screening"),
 H("HZ-21","radiology","Report released without radiologist finalisation or amended silently","Role or state bypass",5,2,"Finalise permission and immutable versions","Technician release attempt; amend after release"),
 H("HZ-22","dental","Procedure on the wrong tooth or surface","Notation confusion",4,3,"Single notation stored, visual confirmation","FDI/universal fixtures round-trip"),
 H("HZ-23","dental","Treatment without valid consent","Consent for an older plan version",4,3,"Consent bound to plan version","Change plan after consent; procedure refused"),
 H("HZ-24","nurse","Unqualified or expired-credential nurse assigned","Eligibility checked at booking only",5,3,"Re-check at assignment and check-in","Expire credential between booking and visit"),
 H("HZ-25","nurse","Missed home visit unnoticed","No timeout escalation",4,3,"Escalation job with owner","No check-in past window raises an action"),
 H("HZ-26","nurse","Medication administered twice","Offline retry duplicates",5,2,"Idempotent task completion","Replay the completion request"),
 H("HZ-27","surgical","Surgery proceeds with revoked privilege or consent","Time of check to time of use",5,2,"Re-check under transaction lock","Revoke concurrently with state transition"),
 H("HZ-28","surgical","Theatre or bed double booked","Concurrent holds",3,3,"Database-level reservation constraint","Concurrent holds on one slot"),
 H("HZ-29","surgical","Complication not routed after discharge","No owner for aftercare",5,2,"Aftercare tasks with escalation","Unacknowledged complication escalates"),
 H("HZ-30","patient","Dependant record visible after delegation revoked","Cached grant",4,3,"Grant checked per request","Revoke then reuse the same session"),
 H("HZ-31","patient","Result shown before authorised release","Unreleased rows in patient API",4,3,"Patient read models include released only","Patient API for draft result"),
 H("HZ-32","patient","Safety message not delivered","Messaging outage",4,3,"Durable outbox with retry and local alert","Outage then recovery: exactly-once effect"),
 H("HZ-33","platform","Cross-tenant disclosure","Missing tenant predicate",5,3,"Tenant scoping on every query","Cross-tenant ids on every object route"),
 H("HZ-34","platform","Safety control switched off by a feature flag","Control wired to a flag",5,2,"Safety controls are never flags (ADR-025)","Turn each flag off; safety negatives still refuse"),
 H("HZ-35","platform","Clinical data lost after failure","Backup missing or unrestorable",5,2,"Backups with tested restore and stated RPO","Restore drill with row and checksum comparison"),
 H("HZ-36","ai","AI output acted on as clinical decision","Draft not distinguished or auto-applied",5,2,"AI never authorises; human confirmation; off by default","Direct apply attempt with flag off and on"),
 H("HZ-37","platform","Arabic/English or RTL rendering reverses dose or value","Bidirectional text mixing digits and units",4,3,"Isolated numeric runs, tested in both directions","Screenshot checks of dose and range strings in AR"),
 H("HZ-38","platform","Date or time shifted by a day","Time zone and day-boundary handling",4,3,"Market time zone for date-only values","Boundary fixtures around midnight Cairo including DST"),
];
const here = new URL(".", import.meta.url).pathname;
fs.writeFileSync(here + "clinical-hazards.v1.json", JSON.stringify({ version: "1.0.0", date: "2026-12-09", hazards: rows }, null, 1));
const md = ["# Clinical hazard register v1 (9 Dec 2026)", "",
  "Engineering draft by the independent qualification workstream. **Not clinically signed off** (needs a named clinical safety officer). Severity and likelihood are pre-control estimates, not incident data. Every control is UNVERIFIED until this workstream re-executes its test. Source: `platform/qualification/hazards.mjs`.", "",
  "| ID | Area | Hazard | Cause | S | L | Risk | Required control | Verification test | Control status |", "|---|---|---|---|---|---|---|---|---|---|",
  ...[...rows].sort((a, b) => b.risk - a.risk || a.id.localeCompare(b.id)).map((r) => `| ${r.id} | ${r.area} | ${r.hazard} | ${r.cause} | ${r.severity} | ${r.likelihood} | ${r.risk} | ${r.requiredControl} | ${r.verificationTest} | ${r.controlStatus} |`)];
fs.writeFileSync(here + "../../_docs/final-closure-2026-12-09/CLINICAL_SAFETY_HAZARD_REGISTER.md", md.join("\n") + "\n");
console.log(rows.length, "hazards;", rows.filter((r) => r.risk >= 15).length, "with risk >= 15");
