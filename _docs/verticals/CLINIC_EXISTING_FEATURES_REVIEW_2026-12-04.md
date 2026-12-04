# Kiorly Clinic: review of existing features (4 Dec 2026)

This is an audit only. Nothing was built, deployed, enabled or changed in any product repository.

On 4 Dec 2026 the founder said: "For the clinic gaps apply them as well for the new features and show me if current features should be modified?" Two things follow:
- The general-clinic world-class rows S03, S06, S08, S12, S18, S19, S20, N09 and T05 are approved for building.
- This document lists the changes the founder should approve to features the Clinic **already has**. Nothing here starts until the founder approves it row by row.

Machine-readable copy: [`clinic-modifications.json`](clinic-modifications.json). Method and format follow [WORLD_CLASS_GAP_AUDIT_2026-12-04.md](WORLD_CLASS_GAP_AUDIT_2026-12-04.md).

**Sources read.** Origin tips were fetched on 4 Dec 2026 and read with `git archive` into a scratch folder, so no shared checkout was touched:
- clinics-management `kiorex` `80921c77` (identical tree to `main` `cfd45788`);
- staff app `kiorly` `origin/main`;
- workspace `platform/engines` 0.13.2;
- KVF in kiorly-radiology `origin/main`.

**Method.**
- I read the Clinic's status documents (`Docs/CLINIC_PLATFORM_CAPABILITIES.md`, `FEATURE_FLAGS.md`, `CLINIC_CLOSURE_2026-12-02.md` and `WC_NURSE_PHYSIO_WAVE2.md`).
- I checked them against the Prisma schema (282 models) and the services, using keyword scans and targeted reads.
- A keyword scan shows only that something exists or is absent; it does not prove depth. Where I did not read the implementation, the row says UNVERIFIED.
- Competitor features come from vendor pages and listings and are paraphrased. They are vendor claims, not tests.

**Rules applied.**
- No tax-authority filing (ADR-011).
- Clinical AI stays off.
- Controlled drugs stay blocked.
- eRx is never legally valid.
- Safety and record-integrity controls are never flags (ADR-025).
- Every behaviour change for general clinics defaults OFF, and nothing is switched on for Dr Ahmed's organisation without the founder.
- Evidence labels follow LLM_HANDOFF section 0.

## Contents
1. Inventory: what the Clinic has today
2. What leading products do (summary, sources)
3. Recommended modifications (39 rows)
4. Top 15 in build order
5. Risk to the live pilot clinic
6. How the approved rows change existing features
7. Duplicated code that should move to the shared engines
8. Keep as is
9. What this review did not verify

## 1. Inventory: what the Clinic has today

All paths are under `clinics-management/`. Every item below is in the code at the origin tip. "DEPLOYED" means it is part of the live pilot build. Most items are BUILT with integration tests; the label is given where it matters.

- **Scheduling and queue.**
  - Code: `apps/api/src/scheduling/` (slot engine, cache, channels), `appointments/`, `front-desk/`.
  - Data: appointment types with buffers, notice, horizon, deposit and new-patient-only; one weekly availability template per clinician; recurring series; slot holds; waitlist with autofill offers (flag); no-show risk (a labelled rule); queue tickets and stages (WAITING, CALLED, IN_EXAM); free-text room labels; waiting-room display.
  - DEPLOYED.
- **Front desk and registration.**
  - Quick check-in that opens a draft encounter.
  - Collection at check-in (cash, InstaPay, Fawry).
  - Kiosk, QR and link self-registration, passport scan, identity match, encrypted offline drafts (`patient-identity/`, `patient-onboarding/`). Most of these are behind `patients.*` flags.
- **EMR.**
  - Encounters with SOAP free text, vitals columns, specialty form responses, ICD-10 diagnoses, allergies, active problems, family links, clinical photos.
  - Sign, lock and amend (`encounters/encounters.service.ts`). AI scribe and assistant exist behind AI flags.
  - Specialty templates are launch-locked until board sign-off (NH010).
- **Orders.**
  - Lab and imaging orders (`clinical/clinical-orders.service.ts`).
  - Lab hand-off to Kiorly Lab with correction handling.
  - Radiology referrals.
  - External results import, trends and critical alerts.
  - FIXTURE_TESTED and LOCAL_E2E_TESTED.
- **eRx.**
  - Prescriptions with CL02 safety checks, signed snapshots and a verification QR.
  - Controlled drugs blocked (E16). Never legally valid.
  - Pharmacy hand-off behind `clinic.eprescription_handoff`.
- **Billing.**
  - Invoices (receipt-like, VAT snapshot); revenue only through `postRevenue`.
  - Split payments, deposits (Kiorex and clinic), refunds and credit notes, packages.
  - Cashier shifts with Z-report, operation instalments, doctor commission rules and statements.
  - Kiorly Pay collections are launch-locked.
  - DEPLOYED.
- **Insurance and TPA.**
  - Payers, contract prices with co-pay, pre-authorisation (basic), claim batches, remittance matching, resubmission (`billing/claims.service.ts`).
  - Eligibility through the provider host is SIMULATED and OFF.
- **Reports.** Today dashboard, P&L, performance, clinic breakdown, acquisition, operations (no-show, utilisation), AR ageing, payouts, branch P&L, Kiorex impact; Excel/PDF export with a weekly schedule (`reports/`).
- **Patient communication.**
  - WhatsApp 24h and 2h reminders, confirm/cancel replies, messaging consent and STOP, transactional email.
  - Recall campaigns exist only as seeded rows.
  - Inbound WhatsApp inbox; the AI receptionist is launch-locked.
  - The hub client is launch-locked, in SHADOW.
- **Staff and roles.**
  - Twelve roles, nav-tab grants per user and per role, money-visibility overrides, clinic privilege grants, MFA.
  - HR: employees, attendance, leave; payroll through expenses.
  - Professional registrations with expiry dates; clinician verification.
- **Multi-branch.** Branch hierarchy (`Clinic.parentClinicId`), patient home branch, branch admin scope, branch P&L. Prices are tenant-wide.
- **Inventory.** None for general clinics; operations record supplies used.
- **Specialty packs.** `pack_physio` (full wave 2, orgScope), `pack_dental` (to be routed to Kiorly Dental KDE, ADR-095) and `pack_aesthetics`; Nurse edition.
- **Patient side.** Kiorex marketplace booking with holds, reschedule links, deposit pay page, consent-gated record share, telehealth video (flag). The `/vertical/v1` patient API serves only Nurse and physio organisations.
- **Mobile.** PWA with offline "today" and phone bottom navigation. Staff app Clinic module: schedule, visits, patients, vitals, lab, prescriptions, radiology, revenue, rounds and growth. No front-desk functions.
- **AR/EN and accessibility.**
  - 5,864 English keys, with no Arabic key missing (21 stale Arabic-only keys).
  - RTL QA (UX-03) and bilingual thermal and A4 printing.
  - axe runs in 26 of about 100 browser specs.

## 2. What leading products do (summary, paraphrased)

- **Jane** (physio and multidisciplinary clinics):
  - real-time branded online booking;
  - an automatic waitlist that tells patients when a slot frees;
  - intake forms sent automatically at booking (consent, history, insurance), answered on any device, with answers going into the chart;
  - a large library of SOAP and discipline templates;
  - an AI scribe.
- **Cliniko:**
  - a calendar with flexible views and repeat appointments;
  - customisable treatment notes;
  - invoices that pull in appointment details, with sent tracking;
  - product sales with barcodes and stock levels.
- **Doctolib:**
  - an agenda with 24/7 online booking;
  - automated SMS and email reminders aimed at no-shows;
  - secure patient messaging, video consultations and follow-up reminders.
  - Feature sets vary by country.
- **Practo Ray and Practo Insta:**
  - prescriptions with templates;
  - invoices with outstanding balances;
  - inventory of reagents, films and consumables with markup;
  - claims and eligibility listed on aggregator pages.
- **athenaOne and Epic (ambulatory reference):**
  - eligibility checked before the visit and again at check-in;
  - denial prevention and a denial work queue;
  - a clinical task inbox;
  - MyChart e-check-in (verify allergies and medicines, sign documents, answer questionnaires, pay before arrival), open scheduling, and a Fast Pass waitlist for earlier slots.
- **Vezeeta (Egypt):** a booking marketplace, plus a doctor app for profile, daily bookings and bills. I found no official detailed module list.
- **Egypt and Gulf clinic systems:**
  - MENA products (ClinicOne, 3yadtk, Kashfy, Medicakare) advertise Arabic-first screens, WhatsApp reminders and confirmations, multi-branch support, and manual insurance claims with pre-authorisation tracking.
  - In Saudi Arabia NPHIES connectivity is described as mandatory for licensed providers. Vendors claim real-time eligibility. I found no official certification list.
  - I found no Egyptian insurer or UHI integration evidence for any vendor.

Most of the sources are vendor marketing or aggregator listings (see the list at the end).

## 3. Recommended modifications

Priority: MUST means it should be built before or with the approved rows. SHOULD means it brings the Clinic to the world-class level. NICE means optional. Sizes: S is up to 1 agent-day, M is 1-3, L is 3-6 and XL is more than 6.

"Shared" names the engine to reuse: `@kiorex/engines` 0.13.x, KVF (kiorly-vertical-framework) or `@kiorex/contracts`.

| # | Area | Today (file, evidence) | Problem vs world-class | Recommended modification | Priority | Shared or Clinic-only (reuse) | Risk to the live pilot | Flag / rollout | Size |
|---|---|---|---|---|---|---|---|---|---|
| CM01 | Platform: shared engine pin | Clinic vendors @kiorex/engines 0.12.0 and contracts 1.57.0; the workspace engines are at 0.13.2 (credentialExpiry, dataProtection, feedback, followupReminders, insuranceCore, inventoryCore, ledgerExport, pdfDocument, arabicText, telehealthSession). `apps/api/package.json; vendor/kiorex-engines-0.12.0.tgz` (BUILT) | Every approved general-clinic row (S06, S08, S12, S18, S19) needs a 0.13.x module the Clinic does not have yet. | Bump the vendored engines to 0.13.x and run the full CI list (typecheck including tests, unit, integration, contracts-pin test) before any row below adopts a module. Covers approved row prerequisite for S06, S08, S12, S18, S19. | MUST | SHARED: @kiorex/engines 0.13.x | **LOW**. Data: none. Staff: none | no flag; pin change only, ship with [skip ci] on main until a planned deploy | S |
| CM02 | Messaging: one sender (ADR-101) | Two send paths: the legacy WhatsApp/SMS/email senders (Meta Cloud provider, email outbox) and the MessagingHub client behind clinic.comms_via_hub (launch-locked, per-org SHADOW/PRIMARY). Sign-in codes already go through the hub with the legacy sender as fallback (commit 2ae35430). `apps/api/src/messaging/whatsapp-send.service.ts; apps/api/src/messaging/email-outbox.service.ts; apps/api/src/comms-hub/comms-hub.service.ts` (FIXTURE_TESTED (hub); DEPLOYED (legacy, live pilot)) | Founder decision of 2 Dec: the platform MessagingHub is the only sender. Two paths mean two consent checks, two retry policies and two delivery logs. | Run the pilot in SHADOW, publish the parity report per message family (reminders, confirmations, OTP, receipts, owner digests), then switch families to PRIMARY one at a time; remove the legacy senders one release after the last family moves. | MUST | SHARED: engines commsClient + MessagingHub (kiorex-platform), CommsOutbox already in Clinic | **HIGH**. Data: none (CommsOutbox exists). Staff: none if parity holds; a missed reminder or OTP is the failure mode | clinic.comms_via_hub stays launch-locked; gate = shadow parity report + hub provider go-live + founder approval; switch per family, legacy fallback kept for one release | M |
| CM03 | Scheduling: opening hours and holidays | Clinic hours are two strings for the whole week (Clinic.openingTime / closingTime); clinician availability is one weekly JSON template plus a blocked list. `apps/api/prisma/schema.prisma (Clinic, ClinicianAvailabilityTemplate); apps/api/src/scheduling/slot-engine.ts` (BUILT) | No per-weekday branch hours and no dated exceptions (Ramadan hours, Eid and national holidays, branch closures). Leading calendars (Cliniko, Jane, Epic) handle these per location. | Add per-weekday hours per branch and a dated exception calendar (market holiday pack plus branch closures, Ramadan hour sets). The slot engine reads them; with no exceptions the slots must be byte-identical to today (parity test). | MUST | CLINIC-ONLY: KVF scheduling (DST-safe opening hours) as reference; market pack for public holidays | **MEDIUM**. Data: additive tables; defaults copied from the existing strings. Staff: none until a clinic edits hours; existing bookings inside a new closure are listed for staff, never cancelled automatically | clinic.branch_hours_v2 OFF; ON for the pilot only after a parity run on a copy of the demo practice | M |
| CM04 | Patient record: demographics | Patient has names (EN/AR), date of birth, gender, one phone, email, national ID and acquisition fields. No address, no emergency contact, no preferred language or channel, no insurance membership. `apps/api/prisma/schema.prisma (Patient)` (BUILT) | Every compared product captures insurance card and emergency contact at registration. Preferred language is needed to send Arabic or English messages per patient; insurance membership is a prerequisite for S06. | Add optional fields: address (encrypted like HomeVisit), emergency contact, preferred language and channel, and insurance memberships (payer, plan, member number, validity) linked to the S06 plan registry. Optional on every form; never mandatory for the pilot. Covers approved row S06 (prerequisite). | MUST | CLINIC-ONLY: contracts patient schemas; engines insuranceCore for membership shape | **LOW**. Data: additive nullable columns and one membership table; no backfill. Staff: new optional fields on registration and patient profile | fields behind clinic.patient_profile_v2 OFF; membership UI follows S06 | S |
| CM05 | EMR: signed note versions | amend() moves a FINALIZED encounter to AMENDED and unlocks it; the SOAP fields are then edited in place. EncounterAmendment stores reason, who and when, but no copy of the signed content. Prescriptions do keep versioned snapshots. `apps/api/src/encounters/encounters.service.ts (amend, about line 652); prisma EncounterAmendment` (BUILT; whether the audit log keeps the prior text is UNVERIFIED) | Medico-legal standard: a signed note is immutable and corrections are visible versions or addenda. Kiorly Nurse (N06) and Kiorly Dental (sealed notes with addenda) already do this; the general Clinic does not. | Snapshot the signed note (SOAP, vitals, diagnoses, template answers) with a hash at sign and at every re-sign; show version history and a diff to clinicians; existing signed notes get a v1 snapshot labelled 'captured at migration'. | MUST | SHARED: KVF charting (sealed notes) and the Clinic rx-snapshot pattern; engines audit-chain | **MEDIUM**. Data: additive snapshot table; one-off backfill of current signed notes (read-only on clinical data). Staff: none for writing notes; a history view is added | not a flag (record integrity, ADR-025); ship dark with backfill, then show the history view | M |
| CM06 | Insurance and TPA | PayerCompany (name, contract ref) with ContractServicePrice and co-pay, PayerPreAuthorization (free-text status, one amount, no lines), ClaimBatch/ClaimLine with rejection reason and resubmission, remittance matching, payer outbox; eligibility through the provider host returns SIMULATED and is OFF. `apps/api/src/billing/claims.service.ts; apps/api/src/provider-host/insurance-provider.service.ts; prisma PayerCompany, PayerPreAuthorization, ClaimLine` (BUILT (MN-05); eligibility FIXTURE_TESTED, OFF) | No plans under a payer (benefit, co-pay and price differ by plan), pre-authorisation has no requested lines or state machine, denials are free text with no coded reasons or follow-up queue, no eligibility at check-in. | Move payers onto engines insuranceCore: payer plus plan registry, prices by plan then payer, pre-authorisation state machine with lines, coded denial reasons and a denial work queue with ageing, eligibility MANUAL or MOCK at booking and check-in. Real payers stay off. Covers approved row S06. | MUST | SHARED: engines insuranceCore (0.13.x) and provider-insurance port; same core as Dental and Pharmacy | **MEDIUM**. Data: each existing PayerCompany becomes a payer with one default plan; existing claims and remittances untouched. Staff: claims staff get a denial queue; front desk sees an eligibility answer (MANUAL/MOCK) | clinic.payers_tpa stays as is; new behaviour under clinic.insurance_v2 OFF for general clinics until the founder turns it on | L |
| CM07 | Billing: invoice lifecycle | Invoice is a receipt-like document: lines carry purpose, quantity, price, discount, tax and amountPaid; there is no status (draft, issued, part-paid, paid, void) and no balance due on the invoice itself. Money moves through RevenueEntry (postRevenue only), BillingPayment allocations, deposits and packages. AR ageing exists as a report. `apps/api/src/invoices/invoices.service.ts; apps/api/prisma/schema.prisma (Invoice, InvoiceLine, BillingPayment, RevenueEntry)` (BUILT; DEPLOYED (pilot)) | Cliniko, Practo Ray and athena show per-invoice status and outstanding balance and a patient statement. Insurance claims (S06) and the accountant export (S18) both need invoice states. | Derive invoice status and balance from allocations and credit notes (computed first, stored later), add a patient account statement, and void only through a linked credit note. Keep postRevenue as the single revenue path. Covers approved row S18 (enables). | MUST | SHARED: engines ledger-export for the statement/export columns; existing revenue-single-path test stays | **HIGH**. Data: none at first (computed in shadow); a stored status column only after the shadow numbers match the pilot's cash close. Staff: cashiers see status and balance; no change to how money is taken | clinic.invoice_lifecycle OFF; run shadow computation on the pilot for one month-end before showing it | L |
| CM08 | Staff: licence expiry | ProfessionalRegistration has registration number, issue and expiry dates and status; ClinicianVerification exists. Nothing alerts on expiry and signing does not check it. `apps/api/prisma/schema.prisma (ProfessionalRegistration); apps/api/src/clinician-verification/` (BUILT) | Approved row S12: expiry alerts and a credential claim used for signing rights. | Adopt engines credentialExpiry: alerts at 60/30/7 days to the clinician and the branch manager; at signing, warn on expired licence. Blocking signing is a second step that the founder approves separately. Covers approved row S12. | MUST | SHARED: engines credentialExpiry (0.13.x) | **MEDIUM**. Data: none. Staff: a warning first; a block later would stop a doctor from signing if the pilot's licence data is incomplete | clinic.credential_alerts OFF; warn-only for the pilot; block mode needs a founder decision and complete licence data | M |
| CM09 | Data protection operations | Consent policy per market, consent events on every change, revocation cancels queued shares, tenant export (SC05), PDPC launch gate. No per-patient access or erasure request workflow, no retention schedule, no legal hold. `apps/api/src/compliance/; Docs/SC05_TENANT_EXPORT.md` (BUILT; consent revocation LOCAL_E2E_TESTED) | Approved row S19 (Egypt PDPL first). | Adopt engines dataProtection: patient data requests (access, portability, correction, erasure, objection) with identity check, retention per market and record type where no counsel-approved period means retain, legal hold always wins. Disposal runs stay disabled until counsel sets periods. Covers approved row S19. | MUST | SHARED: engines dataProtection + consent (E19) | **MEDIUM**. Data: none. Staff: a request queue for the owner; nothing is ever deleted automatically | clinic.data_requests OFF; disposal permanently disabled until a counsel-approved schedule exists | M |
| CM10 | Accounting export and tax lines | Reports export to Excel/PDF with a weekly schedule; invoices snapshot the VAT percent and clinic tax number; market tax labels come from the market pack. No accountant-ready ledger export with standard columns. `apps/api/src/reports/; apps/api/src/invoices/invoices.service.ts (withMarketTaxLabels)` (BUILT) | Approved row S18. Providers file their own tax (ADR-011); the export only makes that easier. | Adopt engines ledgerExport: one accountant CSV/XLSX (invoices, credit notes, payments, VAT lines, tax numbers) shared with Dental, Radiology and Pharmacy. No submission to any authority. Covers approved row S18. | MUST | SHARED: engines ledgerExport + xlsxWriter | **LOW**. Data: none. Staff: a new export button for the owner and finance | clinic.accountant_export OFF for general clinics until the founder turns it on | M |
| CM11 | Check-in: pre-arrival e-check-in | Kiosk check-in, QR self-registration and passport scan exist; quick check-in at the desk creates a draft encounter. Nothing lets a booked patient confirm details, sign consent or answer questions from their phone before arriving. `apps/api/src/front-desk/; apps/web/src/features/kiosk/; apps/api/src/patient-identity/` (BUILT) | Epic MyChart e-check-in (verify allergies and medications, sign documents, answer questionnaires, pay) and Jane intake forms sent at booking. | Send an e-check-in link with the 24h reminder: confirm demographics (CM04), fill S03 forms, sign consent, mark 'on my way'. Front desk sees what is complete. Covers approved row S03. | SHOULD | SHARED: KVF forms + KVF queue tokens (signed QR) + engines consent | **LOW**. Data: none. Staff: front desk sees completed forms; the paper path stays | clinic.digital_forms (S03) OFF for general clinics; e-check-in under the same flag | M |
| CM12 | Queue and waiting-room display | Ticket numbers per clinic; the waiting-room page shows the last called ticket in large type; queue stages WAITING, CALLED, IN_EXAM; room as a free-text label. `apps/web/src/features/front-desk/waiting-room-page.tsx; apps/api/src/front-desk/front-desk.service.ts` (BUILT; DEPLOYED) | No per-doctor or per-room lanes on the display, no estimated wait, no spoken call in Arabic and English; Dental and Radiology now share one queue core. | Display per clinician and room with the ticket only (no names), estimated wait from the existing timestamps, optional bilingual chime and spoken call; move the queue logic onto KVF queue once the founder decides M2. | SHOULD | SHARED: KVF queue (board without patient data) | **MEDIUM**. Data: none. Staff: the front desk calls patients from the same board; the display layout changes | clinic.queue_display_v2 OFF; pilot opt-in after a demo | M |
| CM13 | Rooms and equipment as resources | Rooms are free-text labels (Appointment.roomLabel, Clinic.frontDeskRoomLabels JSON); AppointmentType.requiresRoom exists but no room inventory backs it. `apps/api/prisma/schema.prisma (Appointment, AppointmentType, Clinic); apps/api/src/front-desk/front-desk-room-assign.ts` (BUILT) | Procedures needing a specific room or device (ultrasound, laser, minor OR) can be double-booked; Dental books chairs as resources with an exclusion constraint. | Add a room and equipment registry per branch; the slot engine checks resource conflicts for types that require one. Existing labels become rows; the label column stays for history. | SHOULD | SHARED: KVF scheduling resources (Dental chair model) | **MEDIUM**. Data: backfill rooms from existing labels (additive). Staff: staff pick a room from a list instead of typing | clinic.room_resources OFF | M |
| CM14 | Appointment reminders | Two fixed templates (24h and 2h) through WhatsApp; confirm/cancel quick replies; waitlist offer on cancel. `apps/api/src/messaging/messaging.service.ts (lines 17 and 29)` (DEPLOYED) | Competitors let the clinic set the reminder plan per visit type (for example a 72h confirmation for procedures), with SMS or email fallback and visit preparation text. | Reminder plan per appointment type (offsets, channel order, preparation text) through the hub (CM02); today's 24h/2h plan stays the default. | SHOULD | SHARED: engines engagement (E40) + commsClient | **LOW**. Data: none. Staff: none unless the clinic edits the plan | clinic.reminder_plans OFF; default plan equals today's | S |
| CM15 | Vitals | General clinics store vitals as columns on Encounter (heart rate, SpO2, BP, temperature, weight, height) plus vitalsJson; the Nurse module has a separate VitalsObservation model with critical-value escalation; patient-vitals-charts draws trends. `apps/api/prisma/schema.prisma (Encounter, VitalsObservation); apps/web/src/components/patient-vitals-charts.tsx` (BUILT) | One reading per visit, no respiratory rate, pain score or glucose, no BMI or out-of-range flag, no paediatric percentiles; two models for the same data. | Move general clinics onto timestamped VitalsObservation (several per visit, ranges, BMI, out-of-range flag shown, paediatric percentile view). Encounter columns stay read-only for one release. | SHOULD | CLINIC-ONLY: Clinic VitalsObservation (Nurse), engines safety-rules for ranges | **MEDIUM**. Data: copy existing encounter vitals into observations (additive; columns kept). Staff: the vitals panel changes shape | clinic.vitals_v2 OFF; pilot after a data copy dry run | M |
| CM16 | Price list and visit fees | Two fee sources: AppointmentType.feeAmount (plus clinician overrides) and the service catalogue (ServiceCatalogItem/ServicePrice, tenant-wide with effective dates). Prices are not per branch. `apps/api/prisma/schema.prisma (AppointmentType, ServiceCatalogItem, ServicePrice); apps/api/src/billing/billing.service.ts (resolvePrice)` (BUILT) | A fee can differ between the booking and the invoice; branches in different districts cannot price differently. | Link each appointment type to a catalogue item; add branch price overrides; one resolver order: contract (plan) > branch > tenant > appointment-type fallback. Pilot prices must resolve to the same numbers (parity test). | SHOULD | CLINIC-ONLY: engines insuranceCore price precedence (plan beats payer) | **HIGH**. Data: map existing appointment types to catalogue items (additive); no price changes. Staff: owner sets prices in one place | clinic.price_resolver_v2 OFF; shadow-resolve and diff on the pilot before switching | M |
| CM17 | Packages and session bundles | PatientServicePackage has a free-text name, session count, paid amount and expiry; consumption is recorded per appointment by staff; it is not tied to catalogue items or appointment types. AppointmentSeries separately counts sessions with a cadence. `apps/api/src/billing/patient-money.service.ts (sellPackage, consumePackage); prisma PatientServicePackage, AppointmentSeries` (BUILT; DEPLOYED) | Leading products sell packages from a template tied to services, redeem them at checkout automatically and warn before expiry. Three plan-like models (series, package, care plan) overlap. | Package templates linked to catalogue items; checkout suggests redemption when the visit matches; expiry warnings; per-session revenue release (already a liability). Long term, one session-plan model with N09 visit plans. Covers approved row N09 (related). | SHOULD | SHARED: KVF plans (sessions) — same model as physio visit plans (N09) | **MEDIUM**. Data: existing packages stay valid without a template. Staff: cashier gets a suggestion instead of a manual pick | clinic.package_templates OFF | M |
| CM18 | Instalments | OperationInstallment rows (due date, amount) with WhatsApp instalment reminders. `apps/api/prisma/schema.prisma (OperationInstallment); apps/api/src/messaging/installment-reminders.service.ts` (BUILT) | No computed status (due, overdue, part-paid) and only for operations; KVF instalments already does exact splits and statuses. | Adopt KVF instalments for status and splits on operations and packages; nothing is charged automatically. | SHOULD | SHARED: KVF instalments | **LOW**. Data: statuses recomputed from existing rows; no rewrites. Staff: an overdue list appears | clinic.instalments_v2 OFF | S |
| CM19 | Discount approval | Invoice lines over a fixed 15% discount are flagged discountNeedsApproval (manager). `apps/api/prisma/schema.prisma (InvoiceLine.discountNeedsApproval); Docs/CLINIC_PLATFORM_CAPABILITIES.md section 2` (BUILT) | Threshold is fixed; no reason codes; approval is not a recorded maker-checker step. | Configurable threshold per organisation and role, required reason code, maker-checker approval record, discount report. Default stays 15%. | SHOULD | SHARED: engines maker-checker | **LOW**. Data: none. Staff: only if the owner changes the threshold | no flag needed (default equals today); UI under clinic.discount_policy | S |
| CM20 | Doctor commission sources | Commission comes from CommissionRule (per clinician, service, type, payer) and also Employee.commissionPercent. `apps/api/prisma/schema.prisma (CommissionRule, Employee.commissionPercent); apps/api/src/revenue-share/` (BUILT; DEPLOYED) | Two sources can disagree and produce different statements. | Turn every Employee.commissionPercent into an explicit CommissionRule, then make the column read-only. This is doctor revenue share (MN-02), not the Kiorex commission (which stays OFF). | SHOULD | CLINIC-ONLY: n/a | **HIGH**. Data: one-off conversion; statement parity report before the switch. Staff: none if parity holds | conversion behind clinic.commission_single_source OFF; founder reviews the parity report | S |
| CM21 | Patient feedback | SatisfactionSurveyResponse table exists but nothing in the API writes to it (keyword scan); the capabilities doc says 'trigger on encounter finalize (next)'. `apps/api/prisma/schema.prisma (SatisfactionSurveyResponse); Docs/CLINIC_PLATFORM_CAPABILITIES.md section 3` (PLANNED (table only)) | Approved row S08. | Replace with engines feedback: post-visit survey through the hub, NPS per clinician and branch, complaint ticket with follow-up; drop or migrate the unused table. Covers approved row S08. | SHOULD | SHARED: engines feedback + commsClient | **LOW**. Data: none (table unused). Staff: a feedback inbox for the owner | clinic.feedback OFF for general clinics until the founder turns it on | S |
| CM22 | Incident register | General clinics have a ClinicalIncident table (GAHAR foundation); the full register with two-person review (N05) is answered 403 NURSE_EDITION_REQUIRED for general clinics. `apps/api/src/nurse/incidents.service.ts; prisma ClinicalIncident` (BUILT (Nurse); foundation only for general clinics) | Accreditation (GAHAR in Egypt, CBAHI in KSA) expects incident reporting and review in every clinic. | Expose the N05 register to general clinics (report, two-person review, actions, close). Covers approved row N05 (founder awareness). | SHOULD | CLINIC-ONLY: Nurse N05 code as is | **LOW**. Data: none (same table). Staff: a new screen; reporting is voluntary | safety control, not a flag (ADR-025); founder decides exposure (N05 is on the founder awareness list) | S |
| CM23 | Recall campaigns | RecallCampaign rows are seeded (check-up, lapsed, birthday) and listed; no due list, no sending. `apps/api/src/messaging/messaging.service.ts (lines 198-216)` (PLANNED (foundation)) | Practo, Jane and Dental recall: due lists by rule, consent-aware sends, re-booking. | Adopt engines followupReminders: rules (periodic check-up, chronic follow-up date set at the visit, lapsed patients), due list, marketing consent per channel, sends through the hub. | SHOULD | SHARED: engines followupReminders + engagement (E40) | **LOW**. Data: none. Staff: a due list for reception | clinic.recalls OFF; marketing consent required per patient | M |
| CM24 | Waitlist offers | AppointmentWaitlistEntry, WaitlistOpenSlot and WaitlistSlotOffer with waitlist autofill (clinic.waitlist_autofill); the Kiorex WAITLIST_OFFER handler (G-P0-03) is not built, so acceptance from the patient app does not close the loop. `apps/api/src/messaging/waitlist-autofill.service.ts; apps/web/src/features/front-desk/waitlist-panel.tsx` (BUILT; acceptance path UNVERIFIED end to end) | Epic Fast Pass and Jane: patients offered an earlier slot accept it themselves. | Finish the accept path (first acceptance wins, hold, confirm) and priority rules; share the offer logic with KVF waitlist. | SHOULD | SHARED: KVF waitlist; Kiorex WAITLIST_OFFER route (platform) | **LOW**. Data: none. Staff: none | clinic.waitlist_autofill stays; pilot opt-in | M |
| CM25 | Permissions model | Fixed UserRole enum plus four overlapping grant mechanisms: user nav-tab grants, role nav-tab grants, money-visibility overrides and clinic employee privilege grants; access follows nav tabs. `apps/api/src/user-nav-tabs/; apps/api/src/user-money-visibility/; apps/api/src/user-clinic-privilege-grants/` (BUILT; DEPLOYED (a supervisor-permission hotfix shipped 3 Dec)) | Permission tied to screens is hard to audit and has already needed a hotfix; leading systems use named capabilities with a permission matrix. | Introduce named capabilities (view money, refund, sign, manage patients, export) derived from today's grants; evaluate old and new side by side and publish a diff for the pilot; only then enforce capabilities and show a permission matrix screen. | SHOULD | SHARED: KVF staff-access and capabilities | **HIGH**. Data: none at first (derived); a capability grant table later. Staff: none if the diff is empty; wrong mapping locks staff out or shows money | clinic.capabilities_shadow (log only) then clinic.capabilities_enforce; founder approves the diff | L |
| CM26 | Approved leave and availability | Leave requests and attendance live in HR; clinician availability is a weekly template. Whether approved leave blocks bookable slots is UNVERIFIED. `apps/api/src/hr/hr.service.ts; apps/api/src/scheduling/slot.service.ts` (BUILT (each part)) | Approved leave should remove slots and list booked patients for rescheduling. | Approved leave blocks the clinician's slots and lists affected appointments for the front desk; nothing is cancelled automatically. | SHOULD | CLINIC-ONLY: n/a | **LOW**. Data: none. Staff: front desk receives a reschedule list | clinic.leave_blocks_slots OFF | S |
| CM27 | Calendar interactions | Time-grid calendar; rescheduling opens a separate page; no drag-and-drop in appointment screens (keyword scan). `apps/web/src/features/appointments/appointments-time-grid.tsx; appointment-reschedule-page.tsx` (BUILT; DEPLOYED) | Leading calendars move appointments in place with conflict warnings; multi-clinician day view is common. Multi-column view is UNVERIFIED. | Drag to reschedule and resize with the existing overlap dialog and slot rules; side-by-side clinician columns for the day. | SHOULD | CLINIC-ONLY: Radiology drag-to-reschedule as reference | **LOW**. Data: none. Staff: faster rescheduling; the old page stays | clinic.calendar_dnd OFF; pilot opt-in after a demo | M |
| CM28 | Clinical letters and certificates | Four letter types (sick leave, medical report, referral, fitness) with bilingual free-text bodies. `apps/api/prisma/schema.prisma (ClinicalLetter); apps/api/src/clinical/` (BUILT) | No templates with merge fields, no sealed PDF with a verify QR (sick-leave letters are a common fraud target). | Letter templates with merge fields; sealed PDF with a verification QR like prescriptions; Arabic server PDF with the shared font. | SHOULD | SHARED: engines pdfDocument + arabicText; Clinic rx verification token pattern | **LOW**. Data: none. Staff: none | clinic.letters_v2 OFF | S |
| CM29 | Order sets and in-house tests | Clinical orders are LAB or IMAGING only, with lab hand-off to Kiorly Lab and radiology referrals. `apps/api/prisma/schema.prisma (ClinicalOrderKind); apps/api/src/clinical/clinical-orders.service.ts` (BUILT; hand-offs FIXTURE_TESTED) | No order sets (for example a diabetes panel), no in-clinic procedure or point-of-care test orders that charge to the invoice. | Order sets per clinician or specialty; in-house test and procedure orders linked to catalogue items so they reach the invoice. | SHOULD | CLINIC-ONLY: contracts LabOrderPlaced unchanged | **LOW**. Data: none. Staff: optional faster ordering | clinic.order_sets OFF | M |
| CM30 | Clinician task inbox | Lab results, critical alerts, mobile result reviews, eRx notices and unsigned notes each have their own place. `apps/api/src/clinical/lab-results.service.ts; apps/api/src/mobile/; apps/api/src/clinical/erx-notices.service.ts` (BUILT (parts); a unified inbox is UNVERIFIED) | athenaClinicals clinical task management: one inbox for results to review, unsigned notes and requests. | One clinician inbox (results to acknowledge, unsigned or amended notes, patient requests) on web and the staff app. | SHOULD | CLINIC-ONLY: KVF inbox store | **LOW**. Data: none. Staff: doctors gain one list | clinic.task_inbox OFF | M |
| CM31 | Patient medication list | Medications are recorded per encounter (EncounterMedication); allergies are patient-level; CL02 checks run on the new prescription. `apps/api/prisma/schema.prisma (EncounterMedication, PatientAllergy); apps/api/src/clinical/rx-safety-check.service.ts` (BUILT) | No reconciled current-medication list, so interaction checks may miss medicines prescribed elsewhere. | Patient-level active medication list with reconcile at each visit (continue, stop, external); safety checks read it. Controlled drugs stay blocked; eRx stays not legally valid. | SHOULD | SHARED: @kiorex/erx-core rules; engines safety-rules | **LOW**. Data: none (new list starts empty). Staff: a reconcile step the clinician can skip | clinic.med_reconcile OFF | M |
| CM32 | Patient touchpoints for general clinics | General-clinic patients reach the clinic through the Kiorex marketplace (booking, holds, reschedule links, deposit pay page) and consent-gated record share; /vertical/v1 (forms due, plans, programmes) answers 404 for general clinics. `apps/api/src/nurse/vertical-v1.service.ts; apps/api/src/marketplace/; apps/web/src/features/appointments/deposit-pay-page.tsx` (BUILT; record share behind clinic.record_share_patient_app) | MyChart and athena portals show upcoming visits, released results, receipts, forms and messages in one place. | Serve general clinics on the patient side for: upcoming visits, receipts, released results and forms due, each behind patient consent and its own flag. Covers approved row S03 (forms due). | SHOULD | SHARED: contracts vertical API (/vertical/v1) + kiorex-platform patient app | **MEDIUM**. Data: none. Staff: none for staff | clinic.patient_portal OFF for general clinics; consent grants checked by Kiorex (route not built yet) | L |
| CM33 | Inventory (consumables and products) | No stock module for general clinics; operations record supplies used as free rows. `apps/api/prisma/schema.prisma (OperationSupplyUsed)` (BUILT (supplies record only)) | Practo Ray tracks reagents, films and consumables with markup; Cliniko tracks products and stock levels. | Consumables and sellable products with lots and expiry, deductions from operations and visits, low-stock alerts, product lines on invoices. | SHOULD | SHARED: engines inventoryCore (same as nurse.inventory / clinic.physio_inventory) | **LOW**. Data: none. Staff: optional | clinic.inventory OFF | L |
| CM34 | Specialty templates | Built-in specialty templates are launch-locked until a specialty board signs off (NH010); clinics can author their own templates. `apps/api/src/clinical/launch-specialty-templates.ts; Docs/CL07_SPECIALTY_PACKS.md` (BUILT; locked) | Jane advertises a large template library; general clinics here start from generic SOAP. | Prioritise human sign-off for the five most used specialties in Egyptian polyclinics (internal medicine, paediatrics, OB/GYN, dermatology, orthopaedics); no code change beyond unlocking per sign-off. | SHOULD | CLINIC-ONLY: n/a | **LOW**. Data: none. Staff: new templates appear after sign-off | clinic.specialty_templates.<code> per board sign-off (human gate, never set by code) | S |
| CM35 | Accessibility and theme | 26 of about 100 browser specs run axe; dark mode exists in places; AR/EN locale parity is good (no Arabic key missing, 21 stale Arabic-only keys). `apps/web/e2e/; apps/web/src/locales/` (PARTIAL) | Approved row S20: screen-reader pass, light default, grey dark, phone layout on every staff screen. | Axe on every route in both languages and themes; fix findings; light default with grey dark; remove stale keys and block hard-coded JSX text with a lint rule. Covers approved row S20. | SHOULD | SHARED: shared staff UI tokens (kiorly-ui.css) | **LOW**. Data: none. Staff: visual polish; current theme default is UNVERIFIED | theme changes behind clinic.theme_v2 OFF; a11y fixes need no flag | M |
| CM36 | Staff app front-desk mode | The staff app Clinic module covers schedule, visits, patients, vitals, lab, prescriptions, radiology referrals, revenue and rounds; no check-in, call-next or cash collection. `kiorly app/(tabs)/(more)/clinic/` (BUILT) | Small single-doctor clinics in Egypt often run the desk from a phone. | Front-desk mode in the staff app: check-in, call next, collect and print a receipt (Bluetooth thermal), all through existing APIs. | NICE | CLINIC-ONLY: existing front-desk APIs | **LOW**. Data: none. Staff: optional | mobile bootstrap module clinic.front_desk OFF | M |
| CM37 | Recurring series | AppointmentSeries books by a fixed day cadence with a session count. `apps/api/prisma/schema.prisma (AppointmentSeries)` (BUILT) | No weekday patterns (Sunday and Wednesday), no holiday skip, no move-the-rest action. | Weekday patterns, skip closed days (CM03), and 'move this and following'. Covers approved row T05/N09 (related). | NICE | SHARED: KVF plans | **LOW**. Data: none. Staff: optional | clinic.series_v2 OFF | S |
| CM38 | Group sessions on the appointment model | Appointments are one patient each; group sessions (T05) are built for pack_physio with GroupSession/GroupSessionSeat. `apps/api/src/clinical/physio-wc.service.ts; prisma GroupSession, GroupSessionSeat` (FIXTURE_TESTED (physio)) | Approved row T05 for general clinics (antenatal classes, diabetes education, post-op groups). | Keep group sessions as a separate seat model linked to a clinician slot (do not change Appointment); slots used by a group are blocked for one-to-one booking; each seat bills and checks in like a visit. Covers approved row T05. | SHOULD | CLINIC-ONLY: existing T05 code | **MEDIUM**. Data: none to existing appointments (separate tables). Staff: front desk sees group seats on the calendar | clinic.group_sessions orgScope widened to general clinics only when the founder turns it on | M |
| CM39 | Visit plans for general clinics | Visit plans (one visit, 1-3 weeks, monthly, sessions) exist behind clinic.session_plans (launch-locked, GKN1); pause/resume/extend built for Nurse and Physio (N09). `apps/api/src/nurse/visit-plan.service.ts` (FIXTURE_TESTED) | Approved row N09 for general clinics. | Expose pause, resume and extend on clinic visit plans; reuse the same service. GKN1 stays the gate. Covers approved row N09. | SHOULD | CLINIC-ONLY: existing N09 code; later KVF plans | **LOW**. Data: none. Staff: new actions on plans | clinic.session_plans stays launch-locked (GKN1); founder decides for general clinics | S |

**Totals:** 39 rows. MUST 10, SHOULD 27, NICE 2. Shared 25, Clinic-only 14. Pilot risk: HIGH 5, MEDIUM 11, LOW 23. Rows that carry out an approved row: CM04 (S06 prerequisite), CM06 (S06), CM07 (enables S18), CM08 (S12), CM09 (S19), CM10 (S18), CM11 and CM32 (S03), CM21 (S08), CM35 (S20), CM38 (T05), CM39 (N09).

## 4. Top 15 in build order

CM01 comes first because every shared row needs engines 0.13.x. After that the order is: record integrity and messaging that the pilot already relies on, then the prerequisites of the approved rows, then the approved rows themselves.

| Order | # | Modification | Priority | Pilot risk | Size |
|---|---|---|---|---|---|
| 1 | CM01 | Platform: shared engine pin: Bump the vendored engines to 0.13.x and run the full CI list (typecheck including tests, unit, integration, contracts-pin test) before any row below adopts a module. | MUST | LOW | S |
| 2 | CM02 | Messaging: one sender (ADR-101): Run the pilot in SHADOW, publish the parity report per message family (reminders, confirmations, OTP, receipts, owner digests), then switch families to PRIMARY one at a time | MUST | HIGH | M |
| 3 | CM05 | EMR: signed note versions: Snapshot the signed note (SOAP, vitals, diagnoses, template answers) with a hash at sign and at every re-sign | MUST | MEDIUM | M |
| 4 | CM03 | Scheduling: opening hours and holidays: Add per-weekday hours per branch and a dated exception calendar (market holiday pack plus branch closures, Ramadan hour sets) | MUST | MEDIUM | M |
| 5 | CM04 | Patient record: demographics: Add optional fields: address (encrypted like HomeVisit), emergency contact, preferred language and channel, and insurance memberships (payer, plan, member number, validity) linked to the S06 plan registry | MUST | LOW | S |
| 6 | CM06 | Insurance and TPA: Move payers onto engines insuranceCore: payer plus plan registry, prices by plan then payer, pre-authorisation state machine with lines, coded denial reasons and a denial work queue with ageing, eligibility MANUAL or MOCK at booking and check-in | MUST | MEDIUM | L |
| 7 | CM07 | Billing: invoice lifecycle: Derive invoice status and balance from allocations and credit notes (computed first, stored later), add a patient account statement, and void only through a linked credit note | MUST | HIGH | L |
| 8 | CM08 | Staff: licence expiry: Adopt engines credentialExpiry: alerts at 60/30/7 days to the clinician and the branch manager | MUST | MEDIUM | M |
| 9 | CM09 | Data protection operations: Adopt engines dataProtection: patient data requests (access, portability, correction, erasure, objection) with identity check, retention per market and record type where no counsel-approved period means retain, legal hold always wins | MUST | MEDIUM | M |
| 10 | CM10 | Accounting export and tax lines: Adopt engines ledgerExport: one accountant CSV/XLSX (invoices, credit notes, payments, VAT lines, tax numbers) shared with Dental, Radiology and Pharmacy | MUST | LOW | M |
| 11 | CM11 | Check-in: pre-arrival e-check-in: Send an e-check-in link with the 24h reminder: confirm demographics (CM04), fill S03 forms, sign consent, mark 'on my way' | SHOULD | LOW | M |
| 12 | CM25 | Permissions model: Introduce named capabilities (view money, refund, sign, manage patients, export) derived from today's grants | SHOULD | HIGH | L |
| 13 | CM12 | Queue and waiting-room display: Display per clinician and room with the ticket only (no names), estimated wait from the existing timestamps, optional bilingual chime and spoken call | SHOULD | MEDIUM | M |
| 14 | CM16 | Price list and visit fees: Link each appointment type to a catalogue item | SHOULD | HIGH | M |
| 15 | CM15 | Vitals: Move general clinics onto timestamped VitalsObservation (several per visit, ranges, BMI, out-of-range flag shown, paediatric percentile view) | SHOULD | MEDIUM | M |

## 5. Risk to the live pilot clinic (Dr Ahmed's organisation)

Five rows are HIGH risk because they touch the money path, messages the pilot depends on, or who can see what.

- **CM02 (hub becomes the only sender).** A missed reminder or sign-in code is the failure mode. Keep SHADOW until the parity report is clean, switch one message family at a time, and keep the legacy fallback for one release.
- **CM07 (invoice lifecycle).** Compute status and balance in shadow first. Store nothing until one pilot month-end matches the cash close. `postRevenue` stays the only revenue path.
- **CM16 (one price resolver).** Every pilot price must resolve to the same number. Run a shadow resolution with a diff before switching.
- **CM20 (single commission source).** Doctor statements must not change. The founder reviews a parity report before the conversion.
- **CM25 (named capabilities).** A wrong mapping either locks staff out or shows money to the wrong role. Run a log-only shadow with a published diff, and the founder approves it before enforcement.

Eleven rows are MEDIUM risk. They need additive migrations or backfills: CM03, CM04's membership table, CM05's snapshot backfill, CM06's payer-to-plan mapping, CM13's room backfill and CM15's vitals copy. Some also change a screen the pilot staff use every day (CM12, CM15, CM17, CM38). Every migration is additive. No column is dropped and no clinical or money row is rewritten.

General rules for the pilot:
- No row is switched on for Dr Ahmed's organisation without the founder.
- Clinic changes go to both `kiorex` and `main`. A `main` push without `[skip ci]` deploys to the pilot, so each row needs a planned deploy and its own flag.
- Read-only rows (reports, exports, inboxes) carry the least risk and can go first after CM01.

## 6. How the approved rows change existing features

| Approved row | Existing feature it changes | Modification rows | Note for the pilot |
|---|---|---|---|
| S03 Digital intake | Paper consent uploads on operations, kiosk and QR registration, operation pre-op checklist | CM11, CM32 | Consent PDFs uploaded today stay valid; new forms are versioned beside them |
| S06 Insurance | PayerCompany, ContractServicePrice, PayerPreAuthorization, claims and remittance (MN-05) | CM04, CM06, CM16 | Existing payers become payers with one default plan; existing claims are untouched |
| S08 Feedback | Unused SatisfactionSurveyResponse table | CM21 | No data to move |
| S12 Credentials | ProfessionalRegistration expiry dates, clinician verification | CM08 | Warn first; a signing block needs a separate founder decision |
| S18 Accountant export | Report exports, invoice VAT snapshot, market tax labels | CM07, CM10 | No filing with any authority (ADR-011) |
| S19 Data protection | Consent policy, consent events, SC05 tenant export | CM09 | Nothing is deleted automatically; disposal waits for counsel |
| S20 Accessibility and theme | All staff screens, PWA | CM35 | Visual change for pilot staff only behind `clinic.theme_v2` |
| N09 Visit plans | `clinic.session_plans`, AppointmentSeries, packages | CM17, CM37, CM39 | GKN1 stays the gate |
| T05 Group classes | Appointment model, calendar, check-in | CM38 | Separate seat model, so the Appointment table does not change |

## 7. Duplicated code that should move to the shared engines

| # | What | Where (Clinic) | Merge into | Note |
|---|---|---|---|---|
| D01 | Slot engine | `apps/api/src/scheduling/slot-engine.ts` | KVF scheduling | Keep the Clinic engine (live pilot, ADR-005 reference); share one rule test suite both must pass. No swap. |
| D02 | Waitlist | `apps/api/src/messaging/waitlist-autofill.service.ts; prisma AppointmentWaitlistEntry, WaitlistSlotOffer` | KVF waitlist | Move offer ranking and acceptance to KVF (CM24). |
| D03 | Queue tickets and kiosk queue | `apps/api/src/front-desk/; prisma KioskQueueCounter` | KVF queue | Founder decision M2 (CM12). |
| D04 | Recall and reminders | `apps/api/src/messaging/messaging.service.ts; installment-reminders.service.ts` | engines followupReminders + engagement | CM23, CM14. |
| D05 | Claims and payers | `apps/api/src/billing/claims.ts, claims.service.ts` | engines insuranceCore | CM06 (S06). |
| D06 | Accountant export and invoice numbering | `apps/api/src/reports/, invoices.service.ts (nextInvoiceNumber)` | engines ledgerExport | CM10 (S18); numbering stays per clinic. |
| D07 | Instalments | `prisma OperationInstallment` | KVF instalments | CM18. |
| D08 | Feedback | `prisma SatisfactionSurveyResponse (unused)` | engines feedback | CM21 (S08). |
| D09 | Credential expiry | `prisma ProfessionalRegistration` | engines credentialExpiry | CM08 (S12). |
| D10 | Telehealth sessions | `apps/api/src/telehealth/` | engines telehealthSession (M7) | Adopt the session core when next touched; the Clinic copy is the original. |
| D11 | Message senders | `apps/api/src/messaging/whatsapp-*.ts, email-outbox.service.ts` | engines commsClient + MessagingHub (ADR-101) | CM02. |
| D12 | Flag evaluator | `apps/api/src/feature-flags/` | engines flagGate | Recorded waiver with a 1764-case parity test; keep. |
| D13 | Outbox | `prisma OutboxEvent; messaging delivery` | engines outbox-runner | Recorded waiver (G-P1-04); revisit after the hub cut-over. |
| D14 | Dental chart inside the Clinic | `apps/api/src/dental/; prisma DentalChartTooth` | Kiorly Dental KDE (ADR-095) | Freeze the Clinic chart; route pack_dental organisations to KDE. |
| D15 | Vitals (two models inside the Clinic) | `prisma Encounter vitals columns; VitalsObservation` | Clinic VitalsObservation | CM15. |
| D16 | Upload storage | `apps/api/src/storage/` | engines objectStore (S26) | Adopt the port; keep the scanning adapter. |
| D17 | PDF and Arabic print | `apps/api/src/clinical/rx-print.ts, lab-order-pdf.ts, invoices/invoice-print` | engines pdfDocument + arabicText | CM28; one bilingual font. |
| D18 | Plan-like models | `prisma AppointmentSeries, PatientServicePackage, CarePlan` | KVF plans | CM17, CM37, CM39; one session-plan model over time. |
| D19 | Data protection | `apps/api/src/compliance/; SC05 tenant export` | engines dataProtection + consent | CM09 (S19); E19 parity test already exists. |

## 8. Keep as is (no modification recommended)

- Cashier shifts, Z-report and owner WhatsApp summary (MN-03): matches what MENA clinics expect.
- Split payments, deposits as liabilities, refunds through postRevenue only (MN-01, MN-06).
- eRx: safety checks (CL02), controlled drugs blocked, never legally valid, verification QR: keep exactly as is.
- Consent: events on every change, revocation is immediate and cancels queued shares.
- Patient registration: QR self-registration, kiosk, passport scan, identity match, encrypted offline drafts.
- No-show risk is a labelled rule, not AI; pre-visit summary is a template. Keep the labels.
- Clinical AI (assistant, scribe) stays OFF for the pilot under the founder rule.
- Lab hand-off and correction handling (G-P0-01, G-XP-05) and radiology referrals.

## 9. What this review did not verify

- **Depth.** Rows were checked against the schema and service names, not by running flows.
  - The amendment history of encounter text (CM05) is UNVERIFIED.
  - So are a unified clinician inbox (CM30), multi-column calendar views (CM27), whether leave blocks slots (CM26), and the end-to-end waitlist acceptance path (CM24).
- **Live state.** I read no live flag values, live data or pilot settings. In particular I do not know whether Dr Ahmed's organisation uses payers, packages, instalments or commission rules today. That determines the real migration size of CM06, CM17, CM18 and CM20.
- **Competitor claims.** These come from vendor pages and aggregator listings. I trialled no product. The Vezeeta clinic tools and the Egyptian insurer interfaces were not confirmed from primary documents.
- **Market facts.** That Ramadan hours, GAHAR incident reporting and phone-run front desks matter to Egyptian polyclinics is an informed assumption until discovery interviews confirm it.

## Sources (competitors)
- [Jane: intake forms](https://jane.app/features/intake-forms)
- [Jane: features](https://jane.app/features)
- [Jane: practice management](https://meet.jane.app/practice-management/)
- [Cliniko: features](https://cliniko.com/features/)
- [Cliniko: finance management](https://www.cliniko.com/features/transactions/)
- [Doctolib (Capterra listing)](https://www.capterra.com/p/184480/Doctolib/pricing/)
- [Doctolib Pro (SelectHub)](https://www.selecthub.com/p/patient-scheduling-software/doctolib-pro/)
- [Practo: Insta clinic management](https://www.practo.com/providers/clinics/insta)
- [Practo Ray (Capterra)](https://www.capterra.com/p/167778/Ray/)
- [athenahealth: athenaClinicals, Collector, Communicator](https://www.athenahealth.com/knowledge-hub/healthcare-technology/athenaone-athena-clinicals-collector-communicator)
- [athenahealth: denial management](https://www.athenahealth.com/solutions/athenaone/enhancements/ecr-clearinghouse)
- [Epic: appointment scheduling](https://epic.com/software/appointment-scheduling)
- [Epic: MyChart Fast Pass](https://www.epic.com/epic/post/patients-see-doctor-30-days-sooner-mychart-fast-pass)
- [Vezeeta for Doctors (App Store)](https://apps.apple.com/sa/app/id964542075)
- [Vezeeta: about](https://www.vezeeta.com/en/generic/aboutus)
- [Origami: clinic systems and NPHIES in Saudi Arabia](https://origami.sa/en/blog/clinic-management-system-saudi-healthcare/)
- [MocDoc: NPHIES integration (vendor)](https://mocdoc.com/nphies-integration)
- [ClinicOne (Product Hunt)](https://www.producthunt.com/p/clinicone)
- [3yadtk (MENA, WhatsApp-native)](https://3yadtisys.netlify.app/en)
