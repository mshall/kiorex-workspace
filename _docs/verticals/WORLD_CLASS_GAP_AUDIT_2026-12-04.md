# Kiorly verticals: world-class gap audit (4 Dec 2026)

Audit only. Nothing was built, deployed, enabled or changed in any product repository. The founder asked for this audit on 4 Dec 2026 (LLM_HANDOFF section 9, rules 11-13). It covers Dental, Radiology, Pharmacy, Nurse and Physiotherapy. Build sessions use the numbered gap table in section 3 and its machine-readable copy, [`gap-table.json`](gap-table.json).

**Sources read (origin tips, fetched 4 Dec 2026, read with `git archive` into a scratch folder, so no shared checkout was touched):** kiorly-dental `b8ecf2f`, kiorly-radiology `0f299ad` (KVF included), kiorly-pharmacy `6419551`, clinics-management `kiorex` `440eadb3`, kiorex-platform `674297d9`, kiorly staff app `32571aa`, kiorex-contracts `056c61b`, workspace `c540091` (`platform/engines`, `_docs/dental`, `_docs/radiology`).

**Method.** For each vertical I read the status documents and checked them against the code with a keyword scan of the source (tests, vendor and dist folders excluded). A keyword scan shows that something exists or is absent. It does not prove depth. Where I did not read the implementation, the "Today" column says so or uses UNVERIFIED. Competitor features come from vendor pages and listings, paraphrased in section 2. They are vendor claims, not independent tests.

**Evidence labels** follow LLM_HANDOFF section 0. "BUILT" here means code and tests exist at the origin tip. Nothing in this document is DEPLOYED or ENABLED unless it says so.

**Flag policy applied (handoff section 8):**
- Features for Dental, Radiology, Pharmacy, Nurse and Physio default **ON**.
- Nurse and Physio features in Clinic are scoped to NURSE-edition or `pack_physio` organisations only. They are never on for general clinics or Dr Ahmed's organisation.
- Anything that affects general clinics defaults **OFF** and is on the founder list (section 6).
- These are **always OFF**: live payments, clinical AI, controlled drugs, eRx legal validity, and anything behind a human gate (GPR2, GDN1, GKN1/2, E-10, NH-PH-004 and the like).
- Safety controls are never flags (ADR-025). Rows for safety rules say "n/a (safety)".
- Nothing files tax with an authority (ADR-011).

## Contents
1. What is built today, per vertical
2. What leading products offer (research summary, sources)
3. The gap table (74 rows)
4. Duplicated code: merge candidates
5. Physiotherapy: Clinic pack or its own product?
6. Clinic-affecting features (founder decides)
7. Proposed build split (parallel sessions, shared first)
8. What this audit did not verify

## 1. What is built today

### Dental (`kiorly-dental`, BETA, every `dental.*` flag OFF, not deployed)
- **BUILT** (domain `packages/dental-domain/src`, API `apps/dental-api/src`, web `apps/dental-web`):
  - odontogram in FDI, Universal and Palmer;
  - six-site perio chart (web; the staff app records probing depth only);
  - phased treatment plans with dependencies and consent-gated acceptance;
  - procedure catalogue and fee schedule;
  - chair scheduling with an exclusion constraint;
  - sealed notes with addenda;
  - consent forms, with a legal-review gate and DRAFT text that cannot be signed;
  - prescription records (not eRx);
  - photo, X-ray, DICOM and STL attachments, stored in the database with a 6 MB cap;
  - imaging requests through a simulated port;
  - lab work orders with a disinfection gate;
  - specialty records for endodontics, implants, orthodontics, paediatrics and surgery;
  - sterilisation cycles, biological-indicator results, pack tracing and recall after a failed indicator;
  - invoices, payments, refunds and an accountant CSV;
  - manual insurance claims;
  - recalls and reminders;
  - patient-app link, plan view, visits and "ask for a visit";
  - dashboard;
  - Passport staff sign-in (FIXTURE_TESTED).
- **Tests:** API 155, domain 49 (handoff section 12). Private-stack flow LOCAL_E2E_TESTED.
- **Not built (DENTAL_STATUS, confirmed by scan):** drag-and-drop calendar, plan revision UI, waitlist, radiograph measurement and annotation, equipment alerts, inventory (port only), multi-branch reporting, patient online booking and plan acceptance, offline clinical writes, and staff-app registration, billing and form approval. A production mode is also missing (`KD_MODE=simulated` only).

### Radiology (`kiorly-radiology`, flags OFF, not deployed)
- **BUILT** (`packages/radiology-domain`, `apps/api/src`, edge gateway, FHIR, adapters):
  - referral intake with consent;
  - scheduling per machine, with drag-to-reschedule;
  - modality worklist items and an MPPS handler;
  - technician and radiologist worklists;
  - per-centre templates (free text);
  - peer review enforced at signing;
  - sign, release, addendum and amendment;
  - critical results with escalation;
  - a sealed document with public verification (Latin PDF, Arabic as HTML print);
  - patient and referrer share links with expiry, revoke and audit;
  - patient results through the platform proxy;
  - RIS billing hooks and an accounting CSV;
  - notifications with retry and a dead-letter queue;
  - KPIs, metrics and alert rules;
  - PACS through DICOMweb and Google Drive export (both FIXTURE_TESTED);
  - Passport staff sign-in.
- **Tests:** API 270, with the browser and Orthanc required.
- **Not built:** network DICOM listener (E-3), embedded viewer pane, dictation, insurance (E-7), teleradiology (flag only), prior-study handling, dose tracking, coded structured reporting, protocolling, and outside-CD import.

### Pharmacy (`kiorly-pharmacy`, `Docs/FEATURE_MATRIX.md`)
- **BUILT** (backend, UI, tests and seed for all ten areas):
  - customers, with loyalty and credit;
  - prescriptions: refills, partial fills, transfers, verification queue, substitution, labels;
  - nine clinical safety checks on a synthetic knowledge base (a licensed dataset is NH-PH-009);
  - a controlled register, kept OFF by policy;
  - point of sale: promotions, split payments, shifts, X/Z reports, offline queue;
  - inventory: lots, FEFO, recalls, cold chain, pack conversions (strip selling is supported);
  - purchasing, three-way match and supplier ledger;
  - finance and insurer claims (amount and copay only);
  - admin;
  - 32 reports;
  - the optional marketplace link.
- **Tests:** unit 405, e2e 451 (2 Dec).
- **Not built:** national track-and-trace adapters, own delivery operations, medication synchronisation and adherence, refill by reply, clinical-service records, insurer contracted prices, and Rx priority.

### Nurse (Clinic `kiorex`, NURSE edition, `Docs/NURSE_EDITION.md`)
- **BUILT** (`apps/api/src/nurse`, `apps/web/src/features/nurse`):
  - edition (solo and agency) and sign-up;
  - an 8-service home catalogue;
  - care plans (pause, resume, extend, end);
  - visit plans (4 Dec, LOCAL integration tested);
  - visit record with signing;
  - vitals with critical-value escalation before signing;
  - doctor orders and a medication administration record with blocks;
  - family update link;
  - private-duty shifts with geostamped check-in;
  - roster, dispatch guard and pay statements;
  - lab sample collection;
  - reports;
  - home-visit safety (timer, SOS, unsafe abort).
- **Tests:** Playwright for the solo, agency and safety flows.
- **Not built:** standard nursing assessments, wound care, patient confirmation of visits, family portal, incident register (beyond unsafe abort), amendments to signed records, map view, photo upload of doctor's orders, a staff-app module, and pause or extend for visit plans.

### Physiotherapy (Clinic `pack_physio`, `Docs/CL07_SPECIALTY_PACKS.md`)
- **BUILT, API only** (`apps/api/src/clinical/physio*`):
  - PT01 assessment (pain, range of motion, strength, goals);
  - PT02 plan with package counter;
  - PT03 progress notes, outcome trend and discharge;
  - PT04 referral in;
  - PT05 home exercise list and public share link.
- Visit plans (4 Dec) cover physio sessions at home or in the clinic.
- The built-in template stays launch-locked behind GPR2, a human board sign-off.
- **Not built:** any web screen for the pack (generated types only), validated outcome instruments, exercise library and media, adherence, body chart, group classes, discharge letters, and a staff-app module.

### Shared layers
- `@kiorex/engines` (`platform/engines`, 55 files) holds reference primitives: claims (E34, 24 lines), engagement (E40), procurement (E27), pathway (E21), consent (E19), terminology, safety rules, maker-checker, reconcile, config resolver, provider families (maps, pacs, insurance, push, otp, esign and others), `commsClient`, outbox and inbox runners, and secret store.
- KVF (`kiorly-radiology/packages/vertical-framework`) holds manifests, capabilities, charting, ledger, inbox, comms outbox, SQL outbox, online pay, Passport sign-in, plans, work orders and operating modes.
- The Kiorex patient app has homecare, radiology results, dental plan and care-plan screens.
- The staff app (`kiorly`) has modules for clinic, dental, lab, pay, pharmacy and radiology. It has **no nurse or physio module**.

## 2. What leading products offer (summary, paraphrased)

These are vendor-stated features found on 4 Dec 2026. Search coverage was uneven, and gaps in it are noted.

- **Dental (Dentrix, Open Dental, Curve, Dentally, MENA products).**
  - Open Dental's eServices bundle a patient portal, payment portal, web forms, web scheduling, texting and automated messaging. It submits e-claims through clearinghouses and bridges to imaging devices. Perio can be charted by voice. Eligibility checks there come through third-party engines.
  - The Dentally portal lets patients book online, fill medical history and consent forms at home or on an in-practice tablet, sign treatment plans, check in online and pay balances by link.
  - Dentrix and Curve are rated mainly on scheduling, insurance and billing in listings.
  - MENA products (3yadtk, Dentalore, Bestosys, Dentolize) advertise Arabic-first interfaces, bilingual invoices, WhatsApp, insurance claims, and national health-exchange or NPHIES connectivity, often still "coming soon". I could not verify any certification.
- **Radiology (Sectra, Intelerad/Ambra, Philips).**
  - Sectra's RIS embeds speech recognition and offers a referring-physician portal, a protocol worklist and a resident-to-attending preliminary workflow. Its PACS has hanging protocols and HL7 integration.
  - Sectra DoseTrack shows cumulative and peak skin dose while reporting and alerts on reference levels.
  - Ambra/Intelerad covers outside-CD import, patient and referrer image upload, and cloud PACS/VNA.
  - My searches found nothing on prior-study features or Intelerad RIS specifics. R01 rests on common practice, not on a cited source.
- **Pharmacy (PioneerRx and regional regulators).**
  - PioneerRx offers medication synchronisation built into the workflow, adherence and risk scores, compliance-packaging interfaces, immunisation and medication-therapy services, IVR, and a delivery app with route planning, card payment and controlled-substance capture.
  - **Track-and-trace:**
    - Egypt's EDA runs a unified national track-and-trace system per package.
    - Saudi SFDA runs full track-and-trace (RSD/DTTS) down to dispensing.
    - The UAE launched Tatmeen with serialisation.
    - A secondary source says Egypt requires GS1 DataMatrix serials. I did not confirm that in the EDA guideline itself.
- **Home care / Nurse (AlayaCare).** AlayaCare builds visit verification into the caregiver visit and offers AI-assisted visit optimisation, a client and family portal (schedule, care plan, forms, billing, messaging) and mobile shift offers.
- **Physiotherapy (WebPT, Cliniko, Physitrack, Jane).**
  - Physitrack offers a home-exercise and engagement layer with telehealth, patient messaging and PROMs, and integrates with Cliniko and Jane.
  - WebPT bundles live-video telehealth and an interactive home exercise programme.
  - Jane offers real-time online booking, automated reminders, insurance billing, card payments, intake forms and a large note-template library.
  - Cliniko offers customisable treatment notes, online booking, payments and treatment plans.
  - Most comparison pages are written by competitors.
- **Insurance in the Gulf and Egypt.** A non-official NPHIES workflow guide lists eligibility, prior authorisation, claims (pharmacy and dental included), status and reconciliation. I found nothing official in this pass on Egypt's Universal Health Insurance provider interface. Both adapters stay scaffolds until a human reads the official specifications.

Sources:
- [Open Dental eServices](https://www.opendental.com/site/eservices.html), [Open Dental (Wikipedia)](https://en.wikipedia.org/wiki/Open_Dental)
- [Dentally Portal](https://www.dentally.com/en-gb/dentally-portal), [Dentally patient journey](https://www.dentally.com/en-nz/dental-software-features/patient-journey)
- [Capterra Dentrix vs Open Dental](https://www.capterra.com/compare/2329-122350/Dentrix-vs-Open-Dental), [G2 Curve vs Dentrix](https://www.g2.com/compare/curve-dental-curve-dental-vs-dentrix)
- [3yadtk](https://3yadtisys.netlify.app/en), [Dentalore](https://www.capterra.ae/software/169865/dentalore), [Bestosys](https://www.capterra.ae/software/144398/bestosys), [Dentolize](https://cairoscene.com/Business/How-Egypt-s-Dentolize-is-Quietly-Reshaping-Healthcare-SaaS-Worldwide)
- [ITN: RIS updates (Sectra RIS)](https://www.itnonline.com/content/ris-updates-offer-comprehensive-solutions), [Sectra DoseTrack](https://medical.sectra.com/product/sectra-dosetrack/), [Philips DoseWise Portal](https://images.philips.com/is/content/PhilipsConsumer/Campaigns/HC20140401_DG/Documents/HC20200630_DoseWise_Portal_Product_Brochure.pdf)
- [Ambra Enterprise Image Exchange](https://www.intelerad.com/wp-content/uploads/2022/03/Ambra-Enterprise-Image-Exchange-Datasheet.pdf), [UVA: upload outside CDs via Ambra](https://med.virginia.edu/radiology/wp-content/uploads/sites/191/2020/11/upload-outside-CDs-to-Radiology-PACS.pdf)
- [PioneerRx pharmacy software](https://www.pioneerrx.com/pharmacy-software), [PioneerRx med sync](https://www.pioneerrx.com/blog/featured-feature-medication-synchronization)
- [EDA track-and-trace guideline](https://www.edaegypt.gov.eg/media/qymmg5az/gl-cip-ppmma-001_en-2026.pdf), [EDA track-and-trace news](https://edaegypt.gov.eg/en/media-center/news/egyptian-drug-authority-discusses-latest-updates-and-implementation-mechanisms-of-the-pharmaceutical-track-and-trace-project-with-pharmaceutical-distribution-companies/), [SFDA DTTS integration guide](https://sfda.gov.sa/sites/default/files/2024-08/IntegrationGuideDTTSV21.pdf), [MOHAP Tatmeen launch](https://mohap.gov.ae/en/w/uae-health-authorities-officially-launch-national-drug-tracking-system-tatmeen-), [TraceLink Gulf traceability](https://www.tracelink.com/resources/resource-center/medicines-traceability-across-the-gulf), [LSPedia MEA traceability](https://www.lspedia.com/fr/mea-traceability)
- [AlayaCare platform](https://alayacare.com/alayacare-cloud-platform/), [AlayaCare home care software](https://alayacare.com/home-care-software/)
- [Physitrack vs WebPT](https://www.physitrack.com/comparisons/physitrack-vs-webpt), [Jane features](https://jane.app/features), [Cliniko features](https://cliniko.com/features/), [Pabau Cliniko vs Jane](https://pabau.com/compare/cliniko-vs-jane/)
- [NPHIES workflows (non-official)](https://fadil369.github.io/brainsait-docs/healthcare/nphies/workflows), [MocDoc NPHIES integration](https://mocdoc.com/nphies-integration)

## 3. Gap table

Rows S01-S26 are SHARED (two or more verticals) and are built first. Rows D, R, P, N and T are vertical-only (Dental, Radiology, Pharmacy, Nurse, Physio). Sizes: S up to 1 agent-day, M 1-3, L 3-6, XL more than 6. `<vertical>` in a flag name means one flag per product, for example `dental.online_booking`. All flag names are proposals and must be added to `kiorex-contracts/flags/catalogue.json` (additive) before use.

**Counts** (a shared row counts once for each vertical it covers):

| Vertical | MUST | SHOULD | NICE | Total |
|---|---|---|---|---|
| Dental | 14 | 18 | 1 | 33 |
| Radiology | 14 | 16 | 2 | 32 |
| Nurse | 14 | 14 | 2 | 30 |
| Physio | 14 | 17 | 1 | 32 |
| Pharmacy | 11 | 10 | 2 | 23 |
| **Rows (each counted once)** | 29 | 40 | 5 | 74 |

| # | Vertical(s) | Feature | Scenario | Priority | Scope / shared package | Reuse | Flag and default | Depends on | Size | Today |
|---|---|---|---|---|---|---|---|---|---|---|
| S01 | Dental, Radiology, Nurse, Physio | Online self-booking for vertical products (web widget + Kiorex patient app), with deposits recorded, not charged | Patient books a dental chair, an imaging slot, a physio session or a nurse visit at 11 pm without calling; the slot is held and confirmed by the provider's rules | MUST | SHARED: KVF `scheduling` (slots, holds) + contracts booking-hold schema; patient side in kiorex-platform | Clinic slot-engine rules as the reference (ADR-005 holds); KVF `capabilities`; Radiology `scheduling.ts` | `<vertical>.online_booking`. dental: ON; radiology: ON; nurse: ON (NURSE edition orgs only); physio: ON (pack_physio orgs only) | G-XP-01 2a-A Radiology booking API (decided 3 Dec); Passport service identity; S25 | L | Dental: not built (clinic books after a request). Radiology: Kiorex booking behind launch-locked `kiorex.radiology_bookings`. Nurse/Physio: visit plans via Kiorex (LOCAL tested). |
| S02 | Dental, Radiology, Physio | Waitlist and cancellation backfill (offer a freed slot to the next patient) | A 4 pm implant consult cancels; the system offers it to waitlisted patients by WhatsApp through the hub and the first acceptance books it | SHOULD | SHARED: KVF `waitlist` module | `@kiorex/engines` engagement (E40) for the consent-aware send plan; `commsClient` (ADR-101) | `<vertical>.waitlist`. dental: ON; radiology: ON; physio: ON (pack_physio orgs only) | S01; MessagingHub replies (`kiorex.comms_ingress`, OFF) | M | Dental: not built (DENTAL_STATUS). Radiology: none. Clinic has its own waitlist (Clinic-only code). |
| S03 | Dental, Radiology, Pharmacy, Nurse, Physio | Digital intake: medical-history, consent and questionnaire forms filled at home or on a clinic tablet, signed, versioned | Patient completes the medical history and imaging-safety questionnaire before arriving; staff see changes highlighted; consent is signed on a tablet | MUST | SHARED: KVF `forms` (move Dental consent-form engine from `dental-domain/src/records.ts` here); patient side in kiorex-platform | `@kiorex/engines` consent (E19); Dental legal-review gate on form approval | `<vertical>.digital_forms`. dental: ON; radiology: ON; pharmacy: ON; nurse: ON (NURSE edition orgs only); physio: ON (pack_physio orgs only); generalClinic: OFF (founder list) **(Clinic-affecting)** | S17 (documents); counsel wording per form kind stays a human gate (forms cannot be signed until approved) | L | Dental: consent forms BUILT (DRAFT text cannot be signed). Radiology: screening questions in `screening.ts`. Clinic: no consent-form engine found. |
| S04 | Dental, Radiology, Pharmacy, Nurse, Physio | Pay-by-link and portal balance payment through Kiorly Pay | Patient receives a payment link for an outstanding invoice and pays on the phone | SHOULD | SHARED: `@kiorex/pay-contract` + each product's Kiorly Pay client (already migrated behind OFF flags) | Kiorly Pay product payment API (platform `src/pay`) | `<vertical>.kiorly_pay` (existing). dental: OFF (always-off: live payments); radiology: OFF (always-off: live payments); pharmacy: OFF (always-off: live payments); nurse: OFF (always-off: live payments); physio: OFF (always-off: live payments); generalClinic: OFF | PSP sandbox (founder checklist); Gate D | S | Product clients BUILT and FIXTURE/SIMULATED tested (Kiorly Pay final report); no live provider. |
| S05 | Dental, Nurse, Physio | Instalment schedules and treatment financing records (no stored money, no auto-charge) | Ortho case of EGP 30,000 split into 12 monthly instalments; reception sees due and overdue instalments | SHOULD | SHARED: KVF `ledger` (instalment schedule on an invoice) | KVF `ledger.ts`; Dental `money.ts` | `<vertical>.instalments`. dental: ON; nurse: ON (NURSE edition orgs only); physio: ON (pack_physio orgs only) | Recurring charging stays OFF (live payments) | M | Dental: `dental.kiorly_pay` mentions instalments as a payment option (OFF); no schedule. Nurse: monthly subscription renews schedule only, payment per visit. |
| S06 | Dental, Radiology, Pharmacy, Physio | Insurance: payer and plan registry, contracted price lists, eligibility check, pre-authorisation, claim lifecycle, remittance and denial tracking | Insured patient: reception checks eligibility, requests pre-approval for an MRI or a crown, submits the claim, records partial approval and patient share | MUST | SHARED: `@kiorex/engines` claims (grow E34 from a 24-line reference into a full module) + `insurer` provider family; KVF adapter | `platform/engines/claims.ts` (E34), `provider-insurance.ts`, Pharmacy `payer-claims.service.ts` as merge source | `<vertical>.insurance_claims` (manual/mock); real payer adapters under `KX_WIRE_INSURANCE` + `PROVIDERS_INSURANCE_ENABLED`. dental: ON; radiology: ON; pharmacy: ON; physio: ON (pack_physio orgs only); generalClinic: OFF (founder list); realPayer: OFF (integration, sandbox evidence) **(Clinic-affecting)** | Saudi NPHIES and Egypt UHI adapters are scaffolds only (official specs not verified); payer contracts | XL | Dental: manual claims BUILT. Pharmacy: claims hold amount + copay only; contracted prices not modelled (NEEDS_HUMAN defaults). Radiology: not built (E-7). Physio: none. |
| S07 | Dental, Pharmacy, Radiology, Physio | Recall, refill and re-book campaigns from one engine (rules, due lists, consent-aware sends, outcome tracking) | 6-month hygiene recall, chronic-refill reminder, 'book your next physio session', follow-up imaging recommendation | SHOULD | SHARED: `@kiorex/engines` engagement (extend E40 with due-list rules) + KVF adapter | E40 engagement, `commsClient`; merge Dental `recall.ts` and Pharmacy refill reminders | `<vertical>.recalls`. dental: ON; pharmacy: ON; radiology: ON; physio: ON (pack_physio orgs only) | MessagingHub (`<vertical>.comms_via_hub`, launch-locked) | M | Dental recall BUILT. Pharmacy refill reminders BUILT. Radiology/Physio: none. |
| S08 | Dental, Radiology, Pharmacy, Nurse, Physio | Patient feedback: post-visit survey, NPS, complaint ticket with follow-up | After a visit the patient rates the experience; a low score opens a complaint for the manager | SHOULD | SHARED: `@kiorex/engines` engagement (survey + score) + hub template | E40; MessagingHub | `<vertical>.feedback`. dental: ON; radiology: ON; pharmacy: ON; nurse: ON (NURSE edition orgs only); physio: ON (pack_physio orgs only); generalClinic: OFF (founder list) **(Clinic-affecting)** | Hub templates approval (Meta) is a human step | M | Not built in any vertical (keyword scan found none). |
| S09 | Dental, Radiology, Pharmacy, Nurse, Physio | Management analytics: multi-branch dashboards, provider production, scheduled report e-mails, CSV/XLSX export | Owner of three branches compares chair utilisation, revenue per dentist and no-show rate by branch | MUST | SHARED: KVF `reporting` (KPI definitions with denominators) + shared staff UI chart kit | Radiology KPIs (`ris.ts`), Dental reports, Pharmacy 32 reports as sources | `<vertical>.analytics`. dental: ON; radiology: ON; pharmacy: ON; nurse: ON (NURSE edition orgs only); physio: ON (pack_physio orgs only) | None | L | Dental: single-practice dashboard BUILT; consolidated multi-branch not built. Radiology: KPIs BUILT. Pharmacy: dashboard + 32 reports BUILT. Nurse: summary report BUILT. |
| S10 | Dental, Radiology, Nurse, Physio | Clinic inventory and consumables: lots, expiry, min/max reorder, usage per procedure, supplier orders | Implant and composite stock drops on each procedure; reorder list on Monday; expired anaesthetic blocked | MUST | SHARED: `@kiorex/engines` inventory core (lot, FEFO, movements) + procurement (E27); KVF port binding | `procurement.ts` (E27); Pharmacy inventory as the reference design (Pharmacy keeps its own until merged) | `<vertical>.inventory`. dental: ON; radiology: ON; nurse: ON (NURSE edition orgs only); physio: ON (pack_physio orgs only) | None | L | Dental: implant/anaesthetic lot capture only, inventory is a port. Radiology: inventory port only. Nurse/Physio: none. |
| S11 | Dental, Radiology, Physio | Equipment register, preventive maintenance and calibration reminders, downtime log | Autoclave, X-ray unit, CT, ultrasound therapy device: due service alerts; a machine down blocks its slots | SHOULD | SHARED: KVF `assets` module | Radiology `machines.ts`; Dental `resources.ts` (next service date stored) | `<vertical>.equipment`. dental: ON; radiology: ON; physio: ON (pack_physio orgs only) | S01 (block slots on downtime) | M | Dental stores next service date, no alerts. Radiology machines BUILT, no maintenance. |
| S12 | Dental, Radiology, Pharmacy, Nurse, Physio | Staff licence and credential tracking with expiry alerts; credential claim used for signing rights | A radiologist whose syndicate licence lapsed cannot sign; a nurse's licence expires in 30 days and the agency is warned | MUST | SHARED: `kiorex-account` (Passport) credential claims + `@kiorex/engines` credential-expiry rule | Clinic `clinician-verification` (PRVER) as the reference; Passport staff links | none for the block (safety, ADR-025); alerts `<vertical>.credential_alerts`. dental: ON; radiology: ON; pharmacy: ON; nurse: ON (NURSE edition orgs only); physio: ON (pack_physio orgs only); generalClinic: OFF (founder list) **(Clinic-affecting)** | Handoff 11(c): radiologists via Passport carry no verified credential today | L | Clinic: profession verification BUILT. Radiology/Dental: Passport sign-in has no credential, so radiologists cannot sign (fail-safe). Pharmacy: none. |
| S13 | Nurse, Physio | Staff-app field module for Nurse and Physio: today's route, visit record, vitals, photos, SOS, family update, HEP share | A home nurse or home physio works the whole day from the phone | MUST | SHARED: `kiorly` staff app new module `field` (both editions) | Staff app module registry; Clinic nurse and home-visit APIs (BUILT) | module visible for NURSE edition and pack_physio orgs. nurse: ON (NURSE edition orgs only); physio: ON (pack_physio orgs only); generalClinic: OFF (module hidden) | S14 | L | Staff app modules: clinic, dental, lab, pay, pharmacy, radiology. No nurse or physio module. Nurse web is mobile-first PWA. |
| S14 | Nurse, Physio | Offline field documentation with safe sync (queue writes, conflict rules, never lose a signed record) | Nurse in a basement with no signal records vitals and signs; it syncs later | SHOULD | SHARED: `kiorly` `src/offline` (exists) extended for clinical writes | Staff app offline queue; idempotency keys on Clinic APIs | `clinic.field_offline`. nurse: ON (NURSE edition orgs only); physio: ON (pack_physio orgs only); generalClinic: OFF | S13; clinical review of what may be written offline | L | Staff app offline queue BUILT for non-clinical writes; Dental refuses clinical writes offline by design. |
| S15 | Dental, Nurse, Physio | Video consultation for follow-ups (tele-rehab, tele-nursing check, dental tele-triage) | Physio reviews a home exercise session by video; dentist triages a swelling photo by video | SHOULD | SHARED: `@kiorex/engines` telehealth session core + contracts `telehealth.session.*` (registered in 1.29.0) | Clinic `telehealth/` module (Clinic-only today) | `<vertical>.telehealth`. dental: ON; nurse: ON (NURSE edition orgs only); physio: ON (pack_physio orgs only) | Video provider stays mock; clinic-side reuse for Nurse/Physio is in Clinic already | L | Clinic telehealth BUILT (Clinic-only). Dental: none. |
| S16 | Dental, Nurse, Physio | Patient app: view, accept and e-sign treatment plans and estimates; see remaining sessions | Patient reviews the 3-phase dental plan at home, accepts phase 1, signs consent; physio patient sees 6 of 10 sessions left | SHOULD | SHARED: kiorex-platform patient plans view (generic `plan` card) + contracts | Dental patient plane (`/v1/me/*`), Clinic visit plans | `kiorex.patient_plan_acceptance`. dental: ON; nurse: ON (NURSE edition orgs only); physio: ON (pack_physio orgs only) | S03 consent; counsel on remote acceptance (dental.patient_app gate) | M | Dental: patient app shows plan (read only), no acceptance. Visit plans: booking only. |
| S17 | Dental, Radiology, Pharmacy, Nurse, Physio | Document engine: Arabic-shaped server PDF (invoices, reports, letters, labels) with QR verification | Arabic radiology report or dental invoice as a real PDF, not print-to-PDF; QR verifies it | MUST | SHARED: `@kiorex/engines` documents (font shaping, templates, seal hook) | Radiology `sealed-document.ts` as the source | none (infrastructure). dental: ON; radiology: ON; pharmacy: ON; nurse: ON (NURSE edition orgs only); physio: ON (pack_physio orgs only); generalClinic: n/a (opt-in per document) | Licensed Arabic font file | M | Radiology: Latin PDF + HTML print (E-13). Pharmacy: print-to-PDF of HTML. |
| S18 | Dental, Radiology, Pharmacy, Nurse, Physio | Uniform accountant export and configurable VAT lines, tax numbers on documents (no tax-authority filing) | Accountant receives one monthly export per branch in the same columns from every Kiorly product | SHOULD | SHARED: `@kiorex/engines` ledger-export (columns, VAT lines, tax-number field) | Dental CSV, Radiology CSV, Pharmacy CSV as merge sources; ADR-011 test | none (records only). dental: ON; radiology: ON; pharmacy: ON; nurse: ON (NURSE edition orgs only); physio: ON (pack_physio orgs only); generalClinic: OFF (founder list) **(Clinic-affecting)** | ADR-011 tax-authority scan must stay green | M | Each product has its own CSV (three implementations). |
| S19 | Dental, Radiology, Pharmacy, Nurse, Physio | Data-protection operations: patient data export, retention schedules per market, legal hold, deletion requests (Egypt PDPL first) | Patient asks for a copy of their dental record; old records reach the retention date | MUST | SHARED: `@kiorex/engines` retention + DSAR workflow; KVF adapter | Audit chain, consent ledger (E19) | none for retention enforcement (compliance); export `<vertical>.data_requests`. dental: ON; radiology: ON; pharmacy: ON; nurse: ON (NURSE edition orgs only); physio: ON (pack_physio orgs only); generalClinic: OFF (founder list) **(Clinic-affecting)** | Counsel: retention periods per record type (Dental action 2) | M | Not built as a workflow in any vertical. |
| S20 | Dental, Radiology, Pharmacy, Nurse, Physio | Accessibility and theme parity: screen-reader pass, light default, grey dark, phone layout across all staff UIs | A visually impaired receptionist uses the screen reader in Arabic | SHOULD | SHARED: Shared staff UI kit (`kiorly-ui.css` tokens) consumed by every web | Radiology/Dental redesign tokens | none. dental: ON; radiology: ON; pharmacy: ON; nurse: ON (NURSE edition orgs only); physio: ON (pack_physio orgs only); generalClinic: OFF (founder list) **(Clinic-affecting)** | Handoff 11(a) theme work for Clinic, Pharmacy, Lab | M | Radiology and Dental done (axe only). Clinic, Pharmacy: not yet. |
| S21 | Dental, Radiology, Physio | Referrer portal: external doctors send referrals, see status and released results, receive discharge letters | A GP refers a patient to the imaging centre and gets the report link when released | SHOULD | SHARED: KVF `referrals` (inbound + referrer view) | Radiology sharing (consent, expiry, revoke) BUILT; Clinic referral contracts | `<vertical>.referrer_portal`. dental: ON; radiology: ON; physio: ON (pack_physio orgs only) | Passport identity for referrers | M | Radiology: share links BUILT, no referrer account. Physio: PT04 referral in (API). |
| S22 | Dental, Radiology, Nurse, Physio | Speech dictation for notes and reports (AR/EN) | Radiologist dictates findings; physio dictates a SOAP note | NICE | SHARED: `@kiorex/engines` speech provider family (port + mock) | ProviderHost pattern | `<vertical>.dictation`. dental: OFF (provider + clinical-use decision); radiology: OFF (provider + clinical-use decision); nurse: OFF; physio: OFF; generalClinic: OFF | Speech provider contract; not clinical AI but needs a decision | L | Not built (Radiology gap list). |
| S23 | Dental, Radiology, Physio | Front-desk queue, QR self check-in and waiting-room display from one module | Patient scans a QR at the door, joins the queue, screen calls the ticket | SHOULD | SHARED: KVF `queue` (merge Dental `queue.ts` and Radiology `queue.ts`) | Clinic kiosk as the reference | `<vertical>.self_checkin`. dental: ON; radiology: ON; physio: ON (pack_physio orgs only) | S25 | M | Dental and Radiology each have a queue.ts (87 and 126 lines, different). |
| S24 | Dental, Radiology, Pharmacy, Nurse, Physio | Merge duplicated infrastructure into shared packages (see section 4) | One bug fix in inbox or comms reaches every product | MUST | SHARED: KVF (`inbox-store`, `comms-outbox-store`, `sql-outbox`, `online-pay`, `passport-signin`) + engines | Existing KVF stores and engines runners | none (refactor, behaviour neutral). dental: ON; radiology: ON; generalClinic: n/a (no Clinic code moves in this row) | Rule 11 | M | Dental and Radiology API files with the same names differ by 15 to 283 lines each. |
| S25 | Nurse, Pharmacy | Route planning: order the day's home visits or deliveries, travel legs, map view | Agency dispatcher plans 6 nurses' days; pharmacy driver gets an ordered delivery list | SHOULD | SHARED: `@kiorex/engines` route planner over the maps provider family | `provider-maps.ts`, `provider-maps-amazon.ts`; Clinic travel matrix (mock) | `<vertical>.route_planning`. nurse: ON (NURSE edition orgs only); pharmacy: ON; generalClinic: OFF (`clinic.home_route_view` stays as is) | Maps provider stays mock until approved | M | Nurse: list view + travel legs (mock matrix); map view not built. Pharmacy: none. |
| S26 | Dental, Radiology, Pharmacy, Nurse, Physio | Clinical photo and file store outside the database (object store port, size limits, virus scan) | Dental intraoral photos, wound photos, physio videos larger than 6 MB | MUST | SHARED: `@kiorex/engines` object-store port + adapter (AWS SDK only in adapters) | `provider-malware.ts`; secret store | none (infrastructure). dental: ON; nurse: ON (NURSE edition orgs only); physio: ON (pack_physio orgs only) | Bucket per environment (founder/infra approval for kx-test) | M | Dental: attachments in DB, 6 MB cap. Clinic: storage module exists (Clinic-only). |
| D01 | Dental | Drag-and-drop multi-chair calendar with colour-coded procedures and provider columns | Reception drags a filling to chair 2 at 11:00; conflicts are refused live | MUST | VERTICAL-ONLY | Radiology drag-reschedule pattern; KVF scheduling (S01) | none (core). dental: ON | S01 | M | Not built: booking and rescheduling by dialog (DENTAL_STATUS). |
| D02 | Dental | Plan revisions and alternative plans side by side (option A/B/C) with per-option estimates | Dentist presents implant vs bridge vs partial denture; patient picks one | MUST | VERTICAL-ONLY | `treatment-plan.ts`, API `supersedesPlanId` | none (core). dental: ON | None | M | API supports supersede; web revision UI not built; no alternatives. |
| D03 | Dental | Case acceptance and unscheduled-treatment worklist | Front desk calls patients with accepted but unscheduled treatment; owner tracks acceptance rate | MUST | VERTICAL-ONLY | S09 KPI definitions | none (core). dental: ON | S09 | S | Not built. |
| D04 | Dental | Associate dentist production and percentage splits (records and statements, no payout execution) | Owner pays a visiting endodontist 40% of collected fees monthly | SHOULD | VERTICAL-ONLY | KVF ledger; Clinic revenue-share as the reference design | `dental.provider_splits`. dental: ON | Payouts stay bank-only and OFF (rule 4) | M | Not built in Dental. |
| D05 | Dental | Imaging workspace: viewer link for intraoral, OPG and CBCT through the Radiology ImagingPort, measurement and annotation, before/after photo compare | Dentist measures bone height on the OPG and compares pre/post-whitening photos | SHOULD | VERTICAL-ONLY | Radiology OHIF proxy and image tokens; S26 | `dental.imaging` (existing, OFF until a real adapter). dental: ON for photo compare; ImagingPort real adapter OFF (hardware validation) | Real sensor/CBCT vendor (external) | L | Imaging requests via simulated port; 'open in viewer' and measurement not built. |
| D06 | Dental | Perio: full six-site grid with bleeding/plaque on the staff app, exam-to-exam comparison chart, voice entry | Hygienist charts alone on a tablet; dentist sees pocket-depth change since last year | SHOULD | VERTICAL-ONLY | `perio.ts` | none (core). dental: ON | S22 for voice | M | Web six-site BUILT; phone is probing depth only; no comparison view. |
| D07 | Dental | Staff-app screens for registration, billing and form approval | Receptionist registers and bills from a phone in a small practice | SHOULD | VERTICAL-ONLY | Staff app dental module | `dental.staff_app` (existing, ON). dental: ON | None | M | Not built (DENTAL_STATUS 'Not built'). |
| D08 | Dental | Dental lab case due-date check linked to the fitting appointment | Crown not back from the lab: the fitting visit is flagged two days ahead | SHOULD | VERTICAL-ONLY | `lab-work-orders.ts` | none (core). dental: ON | None | S | Lab work orders BUILT; no link to appointments. |
| D09 | Dental | Prescription templates for common dental regimens (records only; eRx hand-off stays OFF) | After an extraction the dentist prints the usual analgesic + antibiotic regimen in one click | SHOULD | VERTICAL-ONLY | `@kiorex/erx-core` rules (controlled block stays) | `dental.rx_templates`; `dental.erx_handoff` OFF. dental: ON (templates); eRx hand-off OFF (always-off: eRx legal validity) | Template content review by dental lead | S | Prescription records BUILT with 'not an electronic prescription' notice. |
| D10 | Dental | Production mode (KD_MODE=production): Passport sign-in only, real notifier through the hub, object store | Dental can be deployed beyond kx-test | MUST | VERTICAL-ONLY | KVF passport-signin; S26; hub | none. dental: ON | D15 hostnames; Passport client; GDN1 stays human for `dental.enabled` | M | KD_MODE=simulated only (rad-dental gap report). |
| R01 | Radiology | Prior studies: auto-fetch and show relevant priors in the worklist and report editor | Radiologist compares today's chest CT with last year's before reporting | MUST | VERTICAL-ONLY | PACS DICOMweb adapter (QIDO) | none (core). radiology: ON | PACS adapter (FIXTURE today) | M | Not built (no prior-study logic found). |
| R02 | Radiology | Structured reporting: coded templates for BI-RADS, TI-RADS, LI-RADS, Lung-RADS with category-driven follow-up | Mammography report chooses BI-RADS 4 and a biopsy recommendation is created | MUST | VERTICAL-ONLY | Per-centre templates (BUILT); KVF charting | `radiology.structured_reporting`. radiology: ON (structure); built-in clinical template content OFF until E-10 review | E-10 clinical review of template content | M | Free-text templates BUILT; one BI-RADS mention, no coded scheme. |
| R03 | Radiology | Radiation dose tracking: ingest dose reports, cumulative patient dose, reference-level alerts | CT dose above the local reference level is flagged for the physicist | SHOULD | VERTICAL-ONLY | Edge gateway; PACS adapter | `radiology.dose_tracking`. radiology: ON | Reference levels set by the centre's physicist (human input) | L | Not built. |
| R04 | Radiology | Protocolling worklist: radiologist approves or changes the scan protocol before the exam | MRI brain: radiologist adds contrast protocol after reading the history | SHOULD | VERTICAL-ONLY | `state-machine.ts`, `screening.ts` | `radiology.protocolling`. radiology: ON | None | M | Not built. |
| R05 | Radiology | Contrast safety: renal function and allergy check before contrast, premedication record | Patient with low eGFR is stopped before IV contrast until the radiologist decides | MUST | VERTICAL-ONLY | `screening.ts`; Lab results via contracts | none (safety, ADR-025: never a flag). radiology: n/a (safety rule, always active once built; thresholds from the centre) | Thresholds approved by the centre's radiologist | S | Screening has contrast and pregnancy questions; no renal value check. |
| R06 | Radiology | Outside imaging import: CD/DVD and patient or referrer upload into the study list | Patient brings a CD from another centre; reception imports it before the consult | SHOULD | VERTICAL-ONLY | Edge gateway; PACS STOW adapter | `radiology.outside_import`. radiology: ON | PACS adapter | M | Not built. |
| R07 | Radiology | DICOM listener on the edge gateway (C-STORE/C-FIND/MPPS over the network) | Modalities send images and worklist queries directly to the centre gateway | MUST | VERTICAL-ONLY | Edge gateway package; MWL and MPPS handlers (BUILT) | `radiology.edge_gateway` (integration). radiology: OFF until a modality validation record exists (E-3) | Real modality or vendor simulator (external) | L | MWL/MPPS BUILT in API; network listener not built (E-3). |
| R08 | Radiology | Report editor with embedded viewer pane, key images and annotations in the report | Radiologist marks a nodule and the key image appears in the released report | SHOULD | VERTICAL-ONLY | OHIF proxy; CSP rules | none (core). radiology: ON | CSP decision for embedding (frame-ancestors) | M | Viewer opens in a new tab; no embedding (deliberate). |
| R09 | Radiology | Teleradiology: shared reading worklist across centres with licensing checks | A night radiologist reads for two centres | SHOULD | VERTICAL-ONLY | KVF operating modes; S12 credentials | `radiology.teleradiology` (launch-locked). radiology: OFF (human gate FD-R07) | FD-R07 licensing and liability | L | Flag only; not built. |
| R10 | Radiology | Turnaround and radiologist productivity analytics; modality utilisation | Manager sees report TAT by modality and urgent exams past target | SHOULD | VERTICAL-ONLY | Radiology KPIs; S09 | none (core). radiology: ON | S09 | S | KPIs BUILT (Overview); no TAT targets or utilisation view. |
| R11 | Radiology | Exam preparation instructions sent before the appointment (fasting, contrast, clothing) | Patient gets AR/EN prep instructions for an abdominal ultrasound the day before | SHOULD | VERTICAL-ONLY | Hub; reminders (BUILT) | `radiology.prep_instructions`. radiology: ON | Hub | S | Appointment reminders BUILT; no prep content. |
| R12 | Radiology | Screening programme tracking (mammography recall letters, results tracking for BI-RADS 0/3) | Women with BI-RADS 3 are recalled at 6 months | NICE | VERTICAL-ONLY | S07 recalls, R02 | `radiology.screening_programme`. radiology: ON | R02, S07 | M | Not built. |
| P01 | Pharmacy | Track-and-trace: GS1 DataMatrix scan at receiving and dispensing; national system adapters (Egypt EDA, Saudi SFDA RSD, UAE Tatmeen) as mock scaffolds | Pharmacist scans each pack; the serial is checked and reported as dispensed when the national adapter is approved | MUST | VERTICAL-ONLY | Pharmacy barcode module, ProviderHost family pattern | scan `pharmacy.serial_scan`; national adapters `KX_WIRE_TRACK_TRACE`. pharmacy: ON (scan and store serials); national adapters OFF (integration, specs to verify) | Official integration specs per country (EDA guideline, SFDA DTTS guide, Tatmeen) to be read by a human; credentials | L | Barcode scanning BUILT; serial/DataMatrix partly (11 files mention serial); no national adapter. |
| P02 | Pharmacy | Home delivery management: delivery orders, driver assignment, proof of delivery, cash-on-delivery reconciliation | Customer orders by phone; driver delivers 8 orders and returns cash, reconciled at shift close | MUST | VERTICAL-ONLY | S25 route planner; POS shifts | `pharmacy.delivery`. pharmacy: ON | S25; NH-PH-001 discovery confirms workflow | M | Not built (delivery keyword hits are outbox delivery only). |
| P03 | Pharmacy | Medication synchronisation and adherence (align chronic refills to one date, adherence score, late-refill list) | Diabetic patient on 4 medicines collects all on the 1st of the month | SHOULD | VERTICAL-ONLY | S07 recalls; refills (BUILT) | `pharmacy.med_sync`. pharmacy: ON | S07 | M | Refills and reminders BUILT; no sync or adherence. |
| P04 | Pharmacy | Refill requests by WhatsApp reply and patient app, queued for the pharmacist | Patient replies 'refill' to the reminder and the order is prepared | SHOULD | VERTICAL-ONLY | Hub ingress replies; S07 | `pharmacy.refill_requests`. pharmacy: ON | `kiorex.comms_ingress` (OFF) and hub reply routing | M | Not built. |
| P05 | Pharmacy | Pharmacy clinical services records: medication review, BP and glucose checks, counselling notes | Pharmacist records a medication review for an elderly patient on 9 medicines | SHOULD | VERTICAL-ONLY | Customer profile, clinical module | `pharmacy.clinical_services`. pharmacy: ON | Clinical pharmacist advisor (NH-PH-002) for templates | M | Counselling on Rx BUILT; no service records. |
| P06 | Pharmacy | Own online storefront (OTC catalogue, click-and-collect) separate from the Kiorex marketplace | Customer orders OTC items from the pharmacy's own link | NICE | VERTICAL-ONLY | Catalogue, POS, S04 | `pharmacy.storefront`. pharmacy: OFF (human gate NH-PH-004 online ordering rules) | Counsel memo NH-PH-004 | L | Not built. |
| P07 | Pharmacy | Insurance formularies and contracted prices per payer plan; claim batches to TPAs | Insured customer pays the copay; the rest goes on the monthly TPA batch | MUST | VERTICAL-ONLY | S06 claims core | part of `pharmacy.insurance_claims`. pharmacy: ON | S06 | M | Claims amount + copay only; contracted prices not modelled. |
| P08 | Pharmacy | Rx priority (routine, urgent) and verification queue ordering | Urgent antibiotic Rx jumps the queue | NICE | VERTICAL-ONLY | Rx queue | none (core). pharmacy: ON | None | S | Not modelled (schema default). |
| P09 | Pharmacy | Apply the saved staff-app closure patch and finish pharmacy staff-app screens | Owner checks stock and approves a PO from the phone | SHOULD | VERTICAL-ONLY | `kiorly` pharmacy module; session-notes `pharmacy-staff-app-closure.patch` | existing. pharmacy: ON | None | S | Patch in session notes, not applied (handoff 12). |
| N01 | Nurse | Standard nursing assessments with scores: fall risk, pressure-injury risk, nutrition screen, pain scales, consciousness | First home visit to a bed-bound elderly patient scores high pressure-injury risk and adds repositioning to the plan | MUST | VERTICAL-ONLY | Visit record (KNREC01); `@kiorex/engines` pathway (E21) for triggered tasks | assessments `nurse.assessments`; triggered safety prompts never flagged (ADR-025). nurse: ON (NURSE edition orgs only); generalClinic: OFF (edition-gated) | Licensing check for any proprietary scale wording (human) | M | Not built (no Braden/Morton/falls scan hits). |
| N02 | Nurse | Wound care: wound record, measurements, photos, healing trend | Diabetic foot ulcer measured weekly with photos; trend shared with the doctor | MUST | VERTICAL-ONLY | S26 object store; vitals trend pattern | `nurse.wound_care`. nurse: ON (NURSE edition orgs only); generalClinic: OFF (edition-gated) | S26 | M | Wound care exists only as a service name in the catalogue. |
| N03 | Nurse | Visit verification: time + coarse location + patient or family confirmation (code or signature) at visit end | Agency proves to the family that the 2-hour visit happened | SHOULD | VERTICAL-ONLY | Geostamps (BUILT), shifts check-in/out | `nurse.visit_verification`. nurse: ON (NURSE edition orgs only); generalClinic: OFF (edition-gated) | None | S | Geostamped check-in/out BUILT; no patient confirmation. |
| N04 | Nurse | Family portal in the Kiorex patient app: schedule, care plan, visit summaries, invoices, messages | Daughter abroad follows her father's care plan and pays invoices | SHOULD | VERTICAL-ONLY | kiorex-platform homecare screens; family-update token (BUILT); S16 | `nurse.family_portal`. nurse: ON (NURSE edition orgs only); generalClinic: OFF | Consent model for family access (counsel) | M | Family update link (one summary per visit) BUILT; no portal. |
| N05 | Nurse | Incident register: falls, medication errors, near misses, with review and actions | A patient falls during a visit; the incident is logged and reviewed by the agency manager | MUST | VERTICAL-ONLY | Clinic `ClinicalIncident` (used by unsafe-abort) | none (safety, ADR-025). nurse: n/a (safety, active for NURSE edition); generalClinic: OFF (founder list if exposed to clinics) | None | S | Only unsafe-abort writes an incident. |
| N06 | Nurse | Versioned amendments (addenda) to signed visit records | Nurse corrects a vitals value after signing; the original stays visible | MUST | VERTICAL-ONLY | Encounter amendment pattern (BUILT for encounters) | none (record integrity). nurse: ON (edition-gated) | None | S | Signed visit records are locked; amendments are a follow-up (NURSE_EDITION). |
| N07 | Nurse | Open-shift offers to agency nurses and acceptance from the phone | Agency posts a 12-hour night shift; the first verified nurse in zone accepts | SHOULD | VERTICAL-ONLY | Dispatch guard (BUILT), shifts | `nurse.shift_offers`. nurse: ON (NURSE edition orgs only); generalClinic: OFF | S13 | M | Manual assignment and dispatch BUILT; no offers. |
| N08 | Nurse | Specialised procedure checklists: IV/cannula, catheter, NG tube, tracheostomy, injections | Nurse follows the catheter-change checklist and records size and next change date | SHOULD | VERTICAL-ONLY | Visit record checklist | `nurse.procedure_checklists`. nurse: ON for structure; built-in clinical content OFF until CMO review (NH-034 style) | CMO review of checklist content | M | Generic checklist BUILT. |
| N09 | Nurse | Visit plans: pause and extend (today only end and stop-renewal) | Patient travels for two weeks; the plan pauses and resumes | SHOULD | VERTICAL-ONLY | `visit-plan.service.ts`; care-plan pause (BUILT for care plans) | `nurse.care_plans` / `clinic.session_plans` (existing). nurse: ON (edition-gated); physio: ON (pack_physio); generalClinic: OFF (`clinic.session_plans` stays OFF for general clinics) **(Clinic-affecting)** | None | S | Handoff 11(d). |
| N10 | Nurse | Doctor-order photo upload on the web and agency timesheet export | Nurse photographs the doctor's paper order; agency exports monthly timesheets | NICE | VERTICAL-ONLY | Patient documents; pay statements (BUILT) | existing `nurse.mar`. nurse: ON (NURSE edition orgs only); generalClinic: OFF | S26 | S | Not built (NURSE_EDITION follow-ups). |
| T01 | Physio | Physio workspace web UI: assessment, plan, progress notes, discharge, outcome trend | Physiotherapist works the whole episode in the browser, not through the API | MUST | VERTICAL-ONLY | Clinic web feature folder (new `features/physio`); PT01-05 API (BUILT) | `clinic.specialty_templates.physio` (launch-locked) for the built-in template; UI scoped to pack_physio. physio: ON for the workspace (pack_physio orgs); built-in template OFF (human gate GPR2) | None | L | API only (CL07). Web types generated, no screens. |
| T02 | Physio | Validated outcome measures with scoring (pain/function questionnaires per body region) and patient self-completion | Low-back-pain patient fills the questionnaire on the phone at visits 1, 6 and discharge; scores chart over time | MUST | VERTICAL-ONLY | Outcome points (PAIN_NRS, ROM, STRENGTH, FUNCTION) BUILT; S03 forms for self-completion | `clinic.physio_outcomes`. physio: ON (pack_physio); each instrument enabled only after its licence is confirmed (human) | Licence check per instrument (some are copyrighted) | M | Four generic outcome kinds BUILT; no instruments. |
| T03 | Physio | Exercise library and home programme builder with images/video, sets/reps, patient adherence log in the patient app | Patient opens today's exercises, ticks them off; physio sees adherence before the next session | MUST | VERTICAL-ONLY | PT05 HEP + public token (BUILT); S26 media; kiorex-platform patient app | `clinic.physio_hep_app`. physio: ON (pack_physio); clinic uploads its own media, no third-party content shipped | S26; Meta approval of `physio_hep_link` (human) | L | HEP list + share link BUILT; no library, media or adherence. |
| T04 | Physio | Body chart (pain map) on assessment | Patient marks radiating pain; it is saved with the assessment | SHOULD | VERTICAL-ONLY | SVG pattern from Dental odontogram (keyboard, not colour-only) | none (part of workspace). physio: ON (pack_physio) | T01 | M | Not built. |
| T05 | Physio | Group classes with capacity (Pilates, hydrotherapy, post-op groups) | Six patients book a Thursday class; the seventh joins the waitlist | SHOULD | VERTICAL-ONLY | Clinic appointment series; S02 waitlist | `clinic.group_sessions`. physio: ON (pack_physio); generalClinic: OFF (founder list: touches the shared appointment model) **(Clinic-affecting)** | Appointment model change in Clinic | M | Not built. |
| T06 | Physio | Discharge letter to the referrer and episode summary | At discharge the referring orthopaedic surgeon receives the summary with outcome change | SHOULD | VERTICAL-ONLY | PT03 discharge (BUILT); S17 documents; S21 referrer portal | part of workspace. physio: ON (pack_physio) | S17 | S | Discharge record BUILT; no letter. |
| T07 | Physio | Episode-level package and insurance visit caps (sessions authorised vs used) | Insurer authorised 12 sessions; booking the 13th warns | SHOULD | VERTICAL-ONLY | PT02 package counter (BUILT); S06 | part of `clinic.physio_insurance`. physio: ON (pack_physio) | S06 | S | Package counter BUILT; no authorisation cap. |

### Top 10 MUST items (build order)

The order is driven by what unblocks the most rows.

1. **S24.** Merge the duplicated Dental and Radiology infrastructure into KVF first, so that every later feature is written once.
2. **S01.** Online self-booking for the vertical products.
3. **S03.** Digital intake and consent forms.
4. **S06.** Insurance core: eligibility, pre-authorisation and claims. Payers are mock only.
5. **S12.** Credential tracking. Without it, radiologists who sign in through Passport cannot sign reports.
6. **T01.** Physio web workspace. Today the pack is API only.
7. **N01.** Standard nursing assessments.
8. **R01.** Prior studies in the worklist and report editor.
9. **P01.** GS1 serial scanning, with national track-and-trace adapter scaffolds.
10. **D01.** Drag-and-drop multi-chair dental calendar.

Two enablers sit directly under the top 10: **S26** (object store for clinical files) and **S17** (Arabic-shaped PDF).

## 4. Duplicated code: merge candidates

| # | What is duplicated | Where | Merge into | Row |
|---|---|---|---|---|
| M1 | Inbound inbox wiring (103 vs 229 lines), outbox (37 vs 38), comms outbox (90 vs 131), online payments (206 vs 141), staff sign-in (82 vs 66), provider host (113 vs 164), mobile bootstrap (71 vs 56), audit chain (61 vs 62), wire (23 vs 25). Same file names, different code (15 to 283 differing lines each). | `kiorly-dental/apps/dental-api/src/*.ts` and `kiorly-radiology/apps/api/src/*.ts` | KVF (`inbox-store`, `comms-outbox-store`, `sql-outbox`, `online-pay`, `passport-signin` already exist there; finish the move) | S24 |
| M2 | Front-desk queue | Dental `queue.ts` (87), Radiology `queue.ts` (126), Clinic queue tickets and kiosk | KVF `queue` (Dental and Radiology); Clinic stays separate until a founder decision | S23 |
| M3 | Accountant CSV and invoice numbering | Dental billing, Radiology `005_ris_completion.sql` and RIS billing, Pharmacy finance, Clinic invoices | `@kiorex/engines` ledger-export (columns, VAT lines) | S18 |
| M4 | Recall and refill reminders | Dental `recall.ts`, Pharmacy refills, Clinic reminders | `@kiorex/engines` engagement (E40) | S07 |
| M5 | Consent and form engine | Dental `records.ts` (forms, legal-review gate), Radiology screening questions | KVF `forms` + engines consent (E19) | S03 |
| M6 | Insurance claims | Dental manual claims, Pharmacy `payer-claims.service.ts`, engines `claims.ts` | `@kiorex/engines` claims | S06 |
| M7 | Telehealth | Clinic `telehealth/` only today. Any new copy in Dental or Clinic Physio would duplicate it. | engines telehealth session core | S15 |
| M8 | Clinical safety checks (interaction, allergy, duplicate) | Pharmacy `modules/prescriptions/safety`, Clinic CL02, `@kiorex/erx-core` rules | Already noted as one shared engine (NH-PH-009). Not a new row: the licensed dataset is a human step. | (existing) |
| M9 | Outbox and audit copies across four repos (G-02, P1) | Clinic, Pharmacy, Lab, platform | Existing P1 item in `gap-list.json`. Not duplicated here. | (existing) |

## 5. Physiotherapy: Clinic pack or its own product?

**Recommendation: keep Physiotherapy as a Clinic pack (`pack_physio`) and give it a dedicated workspace inside Clinic.** That workspace is T01-T07, scoped to pack organisations. Revisit the question with the founder only if one of the triggers below happens.

Reasons:
- **What physio needs is already in Clinic:**
  - the slot engine and visit plans (4 Dec);
  - home visits with safety;
  - telehealth;
  - packages (MN01);
  - invoices and Kiorly Pay wiring;
  - Kiorex booking;
  - referrals;
  - Passport;
  - the live deployment.
  A separate product would have to rebuild or re-integrate all of these. Rule 11 says to build once.
- **Mixed practices are common.** Many Egyptian physio services sit inside orthopaedic or multi-specialty clinics. A pack serves them in one system. A separate product would force two systems and a cross-product referral for one patient. This is an informed assumption, UNVERIFIED by interviews.
- **The physio gaps are mostly UI and content, not a new domain model.** The PT01-05 API exists. The biggest gaps (T01-T03) are screens, instruments and media.
- **Nurse set the precedent.** ADR-031 made Nurse an edition, not a product, for the same reasons.

Cost comparison (rough, agent-days):

| Option | Work | Rough size | Running cost |
|---|---|---|---|
| A. Stay a pack (recommended) | T01-T07 plus the shared rows that apply | ~15-25 agent-days | No new service. Same Clinic deploy. |
| B. Own product `kiorly-physio` | New repo, API and database, Passport client, KVF adoption, scheduling, billing and Kiorly Pay client, comms through the hub, Kiorex listing and booking contracts, staff-app module, deploy images, kx-test wiring, data migration of pack organisations, plus T01-T07 | ~45-70 agent-days | Two more containers on kx-test (memory is already near 3.7 GB of 4 GB per the rad-dental gap report). More CloudFront and ECR. A second record of truth for mixed clinics. |

**Triggers to revisit:**
- The founder targets physio-only chains as a separate market.
- Physio needs diverge from the Clinic appointment model (memberships, gym-style capacity classes at scale, equipment-heavy hydro centres).
- Clinic deploy risk becomes a blocker for physio release speed.

A middle path is possible later without a new repo: a "Physio edition" like Nurse (`Organization.edition`). That would change the edition enum in Clinic, so it is a founder decision and is not proposed now.

## 6. Clinic-affecting features (founder decides)

These rows would change behaviour, data or UI for **general clinics**. Each defaults **OFF** for general clinics. The vertical products and the NURSE and `pack_physio` scopes still get them ON. None will be switched on for Dr Ahmed's organisation without the founder.

- **S03** Digital intake: medical-history, consent and questionnaire forms filled at home or on a clinic tablet, signed, versioned. Default proposed: OFF (founder list).
- **S06** Insurance: payer and plan registry, contracted price lists, eligibility check, pre-authorisation, claim lifecycle, remittance and denial tracking. Default proposed: OFF (founder list).
- **S08** Patient feedback: post-visit survey, NPS, complaint ticket with follow-up. Default proposed: OFF (founder list).
- **S12** Staff licence and credential tracking with expiry alerts; credential claim used for signing rights. Default proposed: OFF (founder list).
- **S18** Uniform accountant export and configurable VAT lines, tax numbers on documents (no tax-authority filing). Default proposed: OFF (founder list).
- **S19** Data-protection operations: patient data export, retention schedules per market, legal hold, deletion requests (Egypt PDPL first). Default proposed: OFF (founder list).
- **S20** Accessibility and theme parity: screen-reader pass, light default, grey dark, phone layout across all staff UIs. Default proposed: OFF (founder list).
- **N09** Visit plans: pause and extend (today only end and stop-renewal). Default proposed: OFF (`clinic.session_plans` stays OFF for general clinics).
- **T05** Group classes with capacity (Pilates, hydrotherapy, post-op groups). Default proposed: OFF (founder list: touches the shared appointment model).

Also for the founder's awareness:
- **N05 (incident register).** It is built in the Nurse module. If it is exposed to general clinics, it joins this list.
- **S04 (pay-by-link).** It is OFF everywhere because it involves live payments.
- **S24 (code merges).** They move no Clinic code.

The same list is in machine form: `gap-table.json`, rows with `"clinicAffecting": true`.

## 7. Proposed build split (parallel sessions, no overlapping files, shared first)

**Wave 0. Contracts (one short session).**
- Session: `wc-contracts`.
- Owns: `kiorex-contracts`.
- Work: add every proposed flag to `flags/catalogue.json` (catalogue default per section 8, scope rules for edition and pack), plus new event schemas (booking hold for verticals, forms submitted, claim state, serial dispensed, assessment scored). All additive. Bump the minor version.
- This goes first because every other session pins it.

**Wave 1. Shared packages, in parallel. Each session owns one package tree.**

| Session | Owns (files) | Rows |
|---|---|---|
| `wc-engines` | `platform/engines/*` and `kiorex-engines` (build, pack, version bump) | S06 core, S07, S08, S10 core, S12 rule, S15 core, S17, S18, S19, S22 port, S25, S26 port |
| `wc-kvf` | `kiorly-radiology/packages/vertical-framework/*` only (plus `npm run pack:kvf`) | S24, S01 (KVF scheduling), S02, S03 (KVF forms), S05, S09 definitions, S11, S21, S23 |
| `wc-passport` | `kiorex-account` | S12 credential claims |

`wc-kvf` and `wc-radiology` share a repository. They use separate worktrees and touch disjoint folders (`packages/vertical-framework` vs `apps/*`, `packages/radiology-domain`, `packages/edge-gateway`). `wc-radiology` starts its shared-dependent rows after the new KVF tarball exists.

**Wave 2. Verticals and channels, in parallel. Each consumes the new tarballs.**

| Session | Owns (files) | Rows |
|---|---|---|
| `wc-dental` | `kiorly-dental/*` | D01-D10, plus the Dental side of S01-S03, S05-S11, S15-S16, S18-S21, S23, S26 |
| `wc-radiology` | `kiorly-radiology/apps/*`, `packages/radiology-domain`, `packages/edge-gateway`, `packages/adapters` | R01-R12, plus the Radiology side of the shared rows |
| `wc-pharmacy` | `kiorly-pharmacy/*` | P01-P09, plus the Pharmacy side of S03, S06-S09, S12, S17-S19, S25 |
| `wc-clinic-nurse-physio` | `clinics-management` on `kiorex` then `main` with `[skip ci]`: `apps/api/src/nurse/*`, `apps/api/src/clinical/physio*`, new `apps/web/src/features/physio/*`, `apps/web/src/features/nurse/*`, `apps/web/src/features/visit-plans/*`, `prisma/schema.prisma` + new migrations | N01-N10, T01-T07, plus the Nurse and Physio side of the shared rows, all edition- or pack-scoped |
| `wc-staff-app` | `kiorly/*` | S13, S14, D06 phone grid, D07, P09 |
| `wc-patient` | `kiorex-platform/apps/web`, `apps/mobile`, `apps/api/src` patient routes | S01 patient booking, S03 patient forms, S16, N04, T02 self-completion, T03 adherence |

**Why Nurse and Physio share one session:** both edit `schema.prisma` and the Clinic migration sequence. Splitting them would overlap files. If speed matters more, run Physio second, after Nurse pushes.

**Wave 3. Proof (one session).**
- Session: `wc-e2e`.
- Owns: `e2e/test/xp/*` and the registries.
- Work: cross-product scenarios for booking, forms, claims and track-and-trace on the private stack; regenerate `platform/traceability`; run `cd platform && npm test`.

**Not to be built by any session (human or external):**
- NPHIES and UHI real adapters;
- national track-and-trace credentials;
- the licensed drug-interaction dataset;
- the licence for each outcome instrument;
- consent wording;
- clinical content review (GPR2, GDN1, E-10, NH-034);
- prices.

## 8. What this audit did not verify

- **Depth of BUILT items.** For Pharmacy chains, serial scanning and loyalty, I relied on the feature matrix and keyword hits without reading the implementation.
- **Competitor claims.** They come from vendor pages and listings, mostly marketing. I did not trial any product. Egypt UHI provider interfaces and pharmacy-level obligations in the EDA, SFDA and Tatmeen systems were not confirmed from primary specifications.
- **Market facts for Egypt and the Gulf.** Physio inside multi-specialty clinics, pharmacy home delivery volumes and similar facts are informed assumptions until discovery interviews (NH-PH-001) confirm them.
- **Live state.** No live flag values, environments or devices were read.
