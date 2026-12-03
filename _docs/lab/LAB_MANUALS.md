# Laboratory: user manuals (admins, doctors, patients, staff)

Task-oriented manuals for each audience.

> Consolidated 1 Dec 2026 from 5 documents (see `_docs/DOC_MAP.md`). Status labels in each part are unchanged; the earlier files stay in git history.

## Contents of this document

1. Laboratory programme: user manuals (English)
2. Manual: administrators (lab owner or director, and Kiorex platform ops)
3. Manual: doctors (Kiorly Clinic electronic lab orders)
4. Manual: patients
5. Manual: laboratory staff (Kiorly Lab web)

---

## Laboratory programme: user manuals (English)

_Former file: `_docs/lab/manuals/README.md`_

30 Nov 2026. Role-based, written from the built screens and routes. All of it is **pre-release: nothing is deployed, all data in tests is synthetic**, and the Arabic text is machine-drafted. Screen names come from the code (`kiorly-lab/apps/web`, `clinics-management/apps/web`, `kiorex-platform/apps/web`); where a step was taken from documentation rather than seen running it says "(from the docs)". These are not medical, legal or regulatory instructions.

| Manual | For |
|---|---|
| [LAB_MANUALS.md](LAB_MANUALS.md) | Lab staff: reception, phlebotomy, technologists, signatories, supervisors, finance |
| [LAB_MANUALS.md](LAB_MANUALS.md) | Doctors using Kiorly Clinic electronic lab orders, and external doctors |
| [LAB_MANUALS.md](LAB_MANUALS.md) | Patients: booking, secure report link, verifying a report, Diagnostic Wallet |
| [LAB_MANUALS.md](LAB_MANUALS.md) | Lab owners/directors and Kiorex platform ops |

---

## Manual: administrators (lab owner or director, and Kiorex platform ops)

_Former file: `_docs/lab/manuals/ADMINS.md`_

### A. Lab owner or director (Kiorly Lab web)
**First setup** (from the docs, `kiorly-lab/Docs/DEPLOYMENT.md` and `RUNBOOK.md` hold the technical steps): create the lab, branches, staff roles, catalogue, price list, signatories (each needs a licence number).

**Verification and policy** (`/compliance`)
1. *Facility verification*: enter licence, director and evidence reference, then submit. Two different Kiorex reviewers decide; the screen cannot approve you. Until then nothing shows as verified. Accreditation you enter shows "claimed by the lab (not verified)" and later "expired" after its end date.
2. *Policy rules*: propose rules (restricted tests, retention, critical window) with their source; a different person approves. No Egyptian list is shipped: take your own advice.
3. *Participation switches*: Marketplace, Verification network, B2B referral. All off for new standalone labs. Turning on needs a verified facility (marketplace also needs connected mode). Turning off is always allowed; records stay.

**Safety settings**: report revocation policy (`reportRevokeApproval`: owner or director may override the second-signatory default); on-call contacts and outage procedure (`/critical-fallback`); gateway keys (`/devices`); validation badge for instruments (HARDWARE_VALIDATED needs evidence and an owner or director; do not set it without a signed validation record).

**Connection to Kiorex** (`/kiorex-connect`): connected mode emits events; standalone writes none. AI assist has two switches (platform variable and lab setting), both off; there is no screen for it yet.

**Reports**: KPI (`/kpi`), multi-branch (`/consolidated`) and scheduled exports (downloads need sign-in).

**Deployment-level secrets** (for whoever deploys, not for the lab): `REPORT_ATTESTATION_KEY` (32+ chars, from the secrets manager, plus `REPORT_ATTESTATION_KID`; old keys in `REPORT_ATTESTATION_OLD_KEYS`). Without it new reports are HASH_ONLY and no attestation is claimed. `AI_ASSIST_ENABLED` stays unset. Do not deploy without the founder's go-ahead.

### B. Kiorex platform ops
- **Facility review** (API only; no screen yet): `GET /admin/lab/facility-review` lists the queue. One ops user proposes (`POST .../proposals`), a **different** ops user confirms (`.../confirm`), or the maker cancels. The Lab makes the final decision; a Lab refusal is recorded as REFUSED with a closed code.
- **Feature flags**: `kiorex.lab_bookings`, `kiorex.diagnostic_wallet`, `kiorex.lab_compare`, `kiorex.lab_orders`, `kiorex.lab_order_intake`, `kiorex.wallet_ocr` are launch-locked. Unlocking needs the founder's recorded gate evidence (counsel memo NH-LB-014 for bookings). `kiorex.lab_orders` also depends on `kiorex.telemedicine`.
- **External doctor partners**: keys are set in `LAB_INTAKE_PARTNERS=keyId:secret,...`; the Lab's product key for facility posts must be provisioned (NH-LB-063).
- **Never** record `market.eg.live` from code or as an agent; it is the founder's.

### C. Support checklist
Report shows REVOKED: check Revocations. Gateway silent: Devices > status, key expired or revoked. Order refused: check the lab's refusal code (digest, version, expired, cancelled, superseded, already used). Value missing in wallet: consent evidence or UCUM allow-list (unknown units are omitted).

---

## Manual: doctors (Kiorly Clinic electronic lab orders)

_Former file: `_docs/lab/manuals/DOCTORS.md`_

Source: `clinics-management/Docs/LAB_ORDERS_CLINIC.md` and the web feature `features/lab-orders`. Pre-release; synthetic data only. The staff mobile app has **no** lab-orders screen yet.

### Before you can order
Your identity and licence must be **verified** by the clinic (the setting defaults to ENFORCE). Unverified doctors are blocked from issuing (`PRACTITIONER_NOT_VERIFIED`).

### Issue an order
1. Open the encounter orders panel and the lab order composer (feature flag `clinic.lab_order_handoff`).
2. Search the catalogue. Mapped tests are listed first. A free-text test is allowed but flagged **unmapped**; it cannot be synced to telemedicine.
3. Set priority (routine, urgent, STAT), clinical information, fasting, preferred lab (only labs verified by Kiorex are offered; left empty the patient chooses).
4. Issue. Checks run in order: your verification, restricted-test policy (e.g. HIV, drug screens, paternity and genetic tests are blocked unless the organisation authorises them), the patient's lab-results consent, duplicate check (confirm to proceed).
5. The order becomes an immutable, versioned snapshot with a hash and a validity period (default 30 days; STAT 2; urgent 7). The label is **platform-attested, not a legal signature**.

### Change an order
- **Amend**: creates version N+1; the old version is superseded and its check page stops being valid. Not allowed once results exist.
- **Cancel** with a reason code: the check page stops. Not allowed once results exist.
- **Repeat**: a new draft with the same tests, re-checked.
Anyone can verify an order on the public page `/lab-order/<token>` (valid, expired, cancelled or superseded).

### Results (`/lab-orders`)
Detail shows versions, lab progress and results. Values arrive only while the patient's lab-results consent is active. **Trend** compares only the same analyte, unit and method; other series show separately with a notice. A **withdrawn** notice means the lab revoked a report: values remain visible but marked withdrawn, and are excluded from trends. The **Critical** tab lists critical results: acknowledge them (first acknowledgement wins). The acknowledgement reaches the lab only when the clinic and order match; otherwise the lab keeps escalating. Link a follow-up appointment from the result.

### For a patient with a Kiorex account
A Clinic order is stored in Kiorex only for a patient who has linked the account and when `kiorex.lab_orders` is on. The patient books the lab; there is no lab-direct hand-over from the Clinic. A patient without a linked account uses the paper or link flow.

### External doctors (no Clinic)
Submit orders through the Kiorex intake API with partner keys (`POST /lab-orders/intake`, signed requests; flag `kiorex.lab_order_intake`). No partner is onboarded yet; the shape follows a FHIR ServiceRequest mapping that has not been conformance-tested.

### Limits to know
Not built: staff-app screen, order PDF, admin screen for the gate and restricted-test rules, LOINC data, legal signature, reflex testing from the Clinic side.

---

## Manual: patients

_Former file: `_docs/lab/manuals/PATIENTS.md`_

Pre-release. Features marked launch-locked are off until the founder switches them on. Written for patient-facing support staff and for the future help centre; screens from `kiorex-platform/apps/web` routes and the Lab public pages.

### Booking and orders (Kiorex app)
- **Lab** (`/lab`): choose tests and a lab, book and pay. If your doctor issued an electronic order, you book exactly the ordered tests at the lab you choose; the lab checks the order and refuses it if it is cancelled, replaced, expired or already used, and your payment is refunded. Orders you are owed are under `/lab/orders`; a claim code can attach an order given to you outside the app.
- **Compare labs** (`/lab/compare`, launch-locked): price, turnaround, accreditation shown only when the platform has verified it. Ranking never uses commission. Ratings are not available yet.
- A lab may also have its own booking page (`/s/<lab name>`). A request there is confirmed by the lab before it becomes an order.

### Getting your report
- Open the secure link the lab sends (`/r/<token>`), request the one-time code, enter it, then download. Nothing clinical is shown before the code.
- You choose where results go; the lab releases only to channels you consented to.

### Checking a report is genuine
Scan the QR code or type the verification code at the lab's verify page. You see: valid, replaced by a newer version, withdrawn, or integrity failed, plus the lab name and signing time. You may drop your PDF on the page: it is checked **in your browser** and never uploaded. A match means the platform recorded this exact document. **It is not a legal signature**, and it does not say the result is clinically right. A withdrawn report must not be relied on: ask the lab.

### Diagnostic Wallet (`/wallet`, launch-locked)
- Your released results with value, unit, reference range, method and performing lab, and a link back to verification.
- **Trends** appear only for like-with-like results (same method and unit family). Otherwise results are shown side by side.
- **Share** with a doctor by a time-limited link (revocable); give **family or caregiver** access (revocable).
- **Upload** an outside report: it is always labelled **unverified**; automatic reading (OCR) is not available and would never count as proof.
- If a lab withdraws a report, its values show as withdrawn.

### Privacy points
Values reach your wallet only with your recorded consent. Kiorex does not send your Kiorex identity to a clinic with lab events. You can withdraw access at any time.

### Not available yet
Verified patient ratings, insurance eligibility, WhatsApp ordering, home-collection tracking in the wallet app (from the docs; the mobile lab screen exists, its home-collection steps were not checked), Arabic reviewed by a native speaker.

---

## Manual: laboratory staff (Kiorly Lab web)

_Former file: `_docs/lab/manuals/STAFF.md`_

Menu entries appear only for roles allowed to use them. If something is missing, your role does not have the permission; ask your owner or director.

### Roles at a glance
| Role | Typical work |
|---|---|
| Reception | register patients, orders, appointments, queue, electronic orders |
| Phlebotomist | collection, labels, home visits (`/phleb`, mobile work app) |
| Technologist | accessioning, worklist, results, QC, devices |
| Authorised signatory, Lab director | validation, sign and release, revocation, critical alerts |
| Supervisor, Branch manager | exceptions, stock, reports |
| Finance | billing, payments, cash close, B2B invoices |
| Owner | everything, including settings and plan |

### 1. A normal order
1. **Patients / Reception**: find or register the patient (check name and date of birth against the ID). Merging records is a controlled action.
2. **Orders > New**: choose tests (from the lab's catalogue) and referrer. Changes after saving are revisions and are audited.
3. **Billing**: take payment as your lab policy requires. Payment never marks a test as done.
4. **Collection**: print labels (Code 128/QR). Label at the bedside. Never relabel a tube to another patient; see section 5.
5. **Accessioning**: receive the specimen; reject with a reason if unsuitable (temperature, volume, labelling). Recollection is requested from the same screen.
6. **Worklist**: enter results by hand or review analyzer results. Flags, reference intervals and delta checks show automatically.
7. **QC**: the day's QC must pass; results are blocked by the QC gate if it has not (the database checks this too).
8. **Validation**: technical, then clinical validation by someone allowed to validate. Auto-verification applies only where the lab has set rules.
9. **Release**: a signatory signs (licence number is recorded). Release goes to the channels the patient consented to. The PDF carries a QR code and a typed verification code.

### 2. Critical results
`Critical` shows alerts. Acknowledge with read-back. If the chain fails: **Critical fallback** (`/critical-fallback`): on-call contacts, declare an outage (the written procedure then shows to all staff), log a manual escalation (phone, in person), review delivery problems. Payment never delays a critical alert.

### 3. Analyzer results
- Messages arrive through the Lab Gateway. **Devices** (`/devices`): keys (shown once; rotate gives a grace period; revoke is final), the device registry badge, and **unmatched results**.
- **Connection and mapping** (Devices > Device registry, per instrument; Lab Device Gateway, ADR-106, off until each model is validated): how the gateway reaches the analyzer, a credential **reference** only (never the password), and the device code mapping with unit and measuring range. Results from a gateway arrive preliminary; a held result (unknown code, wrong unit, outside the measuring range) waits in **Unmatched results** with its reason. Vendor checklist: `_docs/lab/LAB_DEVICE_ONBOARDING.md`.
- An unmatched result is never applied automatically. Link it to a specimen only after the patient-safety check, or dismiss it with a reason.
- The badge says exactly what was tested. Today every model is "simulated only": do not treat any instrument link as validated.

### 4. Electronic orders (`/intake`)
Orders from clinics and doctors show "Prescriber verified by the issuer" or "Prescriber NOT verified". An unverified order is refused. Cancelled and replaced orders stay listed with a notice. Confirm a possible duplicate before accepting. Extra tests from an amendment are never created automatically: each needs a **reflex authorisation** (reason, charge confirmation, approval by someone who can validate).

### 5. Exceptions and safety
- **Specimen exceptions**: look up by global id; relabel or move to another order of the **same patient**, with a witness and a reason.
- **Entered in error**: mark a result entered in error; the original is kept.
- **Corrections**: a correction creates a new report version; the old one stays and is marked superseded.
- **Revocations** (`/revocations`): a wrong-patient or wrong-document report is revoked, never deleted. With two or more signatories a different signatory approves.

### 6. Network, storefront, stock, quality
- **Lab Network** (`/network`): invite a partner by code; quote, referral (needs patient consent and a specimen), receipt by global specimen id, results back are read-only and name the performing lab; invoices, payment recording (payer) and confirmation (issuer), disputes. No payment rail exists.
- **Storefront** (`/storefront`): your own branded booking page. A request is not an order until staff confirm it.
- **Conversations** (`/inbox`): demonstration only (mock). Do not tell patients it is live.
- **Stock safety** (`/inventory-extras`): opened-reagent stability, quarantine, recalls (matching lots are quarantined), supplier returns, branch transfers.
- **Audits and competency** (`/quality-extras`): internal audits (findings raise non-conformities), management review, competency (nobody assesses themselves), accreditation evidence coverage. This is not an accreditation.
- **KPI** (`/kpi`), **Multi-branch reports** (`/consolidated`, CSV, scheduled export): only measured values; "no data yet" means none. Targets are proposals.

### 7. Things the system will not do
Release without a signatory; delete a report; reassign a specimen to another patient; show a lab as verified or accredited without evidence; send a result value to the patient vault without recorded consent.
