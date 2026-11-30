# Manual: laboratory staff (Kiorly Lab web)

Menu entries appear only for roles allowed to use them. If something is missing, your role does not have the permission; ask your owner or director.

## Roles at a glance
| Role | Typical work |
|---|---|
| Reception | register patients, orders, appointments, queue, electronic orders |
| Phlebotomist | collection, labels, home visits (`/phleb`, mobile work app) |
| Technologist | accessioning, worklist, results, QC, devices |
| Authorised signatory, Lab director | validation, sign and release, revocation, critical alerts |
| Supervisor, Branch manager | exceptions, stock, reports |
| Finance | billing, payments, cash close, B2B invoices |
| Owner | everything, including settings and plan |

## 1. A normal order
1. **Patients / Reception**: find or register the patient (check name and date of birth against the ID). Merging records is a controlled action.
2. **Orders > New**: choose tests (from the lab's catalogue) and referrer. Changes after saving are revisions and are audited.
3. **Billing**: take payment as your lab policy requires. Payment never marks a test as done.
4. **Collection**: print labels (Code 128/QR). Label at the bedside. Never relabel a tube to another patient; see section 5.
5. **Accessioning**: receive the specimen; reject with a reason if unsuitable (temperature, volume, labelling). Recollection is requested from the same screen.
6. **Worklist**: enter results by hand or review analyzer results. Flags, reference intervals and delta checks show automatically.
7. **QC**: the day's QC must pass; results are blocked by the QC gate if it has not (the database checks this too).
8. **Validation**: technical, then clinical validation by someone allowed to validate. Auto-verification applies only where the lab has set rules.
9. **Release**: a signatory signs (licence number is recorded). Release goes to the channels the patient consented to. The PDF carries a QR code and a typed verification code.

## 2. Critical results
`Critical` shows alerts. Acknowledge with read-back. If the chain fails: **Critical fallback** (`/critical-fallback`): on-call contacts, declare an outage (the written procedure then shows to all staff), log a manual escalation (phone, in person), review delivery problems. Payment never delays a critical alert.

## 3. Analyzer results
- Messages arrive through the Lab Gateway. **Devices** (`/devices`): keys (shown once; rotate gives a grace period; revoke is final), the device registry badge, and **unmatched results**.
- An unmatched result is never applied automatically. Link it to a specimen only after the patient-safety check, or dismiss it with a reason.
- The badge says exactly what was tested. Today every model is "simulated only": do not treat any instrument link as validated.

## 4. Electronic orders (`/intake`)
Orders from clinics and doctors show "Prescriber verified by the issuer" or "Prescriber NOT verified". An unverified order is refused. Cancelled and replaced orders stay listed with a notice. Confirm a possible duplicate before accepting. Extra tests from an amendment are never created automatically: each needs a **reflex authorisation** (reason, charge confirmation, approval by someone who can validate).

## 5. Exceptions and safety
- **Specimen exceptions**: look up by global id; relabel or move to another order of the **same patient**, with a witness and a reason.
- **Entered in error**: mark a result entered in error; the original is kept.
- **Corrections**: a correction creates a new report version; the old one stays and is marked superseded.
- **Revocations** (`/revocations`): a wrong-patient or wrong-document report is revoked, never deleted. With two or more signatories a different signatory approves.

## 6. Network, storefront, stock, quality
- **Lab Network** (`/network`): invite a partner by code; quote, referral (needs patient consent and a specimen), receipt by global specimen id, results back are read-only and name the performing lab; invoices, payment recording (payer) and confirmation (issuer), disputes. No payment rail exists.
- **Storefront** (`/storefront`): your own branded booking page. A request is not an order until staff confirm it.
- **Conversations** (`/inbox`): demonstration only (mock). Do not tell patients it is live.
- **Stock safety** (`/inventory-extras`): opened-reagent stability, quarantine, recalls (matching lots are quarantined), supplier returns, branch transfers.
- **Audits and competency** (`/quality-extras`): internal audits (findings raise non-conformities), management review, competency (nobody assesses themselves), accreditation evidence coverage. This is not an accreditation.
- **KPI** (`/kpi`), **Multi-branch reports** (`/consolidated`, CSV, scheduled export): only measured values; "no data yet" means none. Targets are proposals.

## 7. Things the system will not do
Release without a signatory; delete a report; reassign a specimen to another patient; show a lab as verified or accredited without evidence; send a result value to the patient vault without recorded consent.
