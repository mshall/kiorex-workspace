# KX00 — Master Blueprint & Reading Guide
Source: 1PCtr6eLZsin2wRXCw6MiC0YikOBrvSFV
Revision: Rev 2.8 · Reference Edition, updated 27 November 2026 (previous: Rev 2.4; adds KX-34 Environment, Domain and Routing Standard, the supplementary Pay volumes, the 27 Nov 2026 status board and ADR-059 accepted)

WHAT CHANGED IN REV 2.8: ADR-059 is accepted. New volume KX-34 (35 volumes, KX-00 to KX-34) and two supplementary Pay volumes PAY-01 and PAY-02. Status board of 27 Nov 2026: Clinic deployed on AWS (24, 25 and 27 Nov), Huawei Cloud as the initial production hosting decision behind an OpenTofu provider switch, the promotion rule, commission defaults and the cash-transfer tender. Unchanged: strategy, brands, business model, financial figures.

> Cleaned from Drive text extraction; symbols dropped by extractor (≥ ≤ × → bullets) restored where obvious; headers/footers removed. Owner role: CEO. Supersedes: KX00 Rev 2.2 (19 Nov 2026). Audience: Founders, investors, engineering & operations leads.

Subtitle: One ecosystem, two brands, five products — how Kiorex and Kiorly decouple, make money, launch in Egypt and scale, and where every detail lives.

## WHAT CHANGED IN REV 2.4
- Volumes KX-25 to KX-33 are in the reading order below: **34 volumes, KX-00 to KX-33** (KX-25 storage and KX-26 architecture were missing from the table; KX-27 to KX-33 are the Growth Engine set).
- A Rev 2.4 build status table (24 Nov 2026) replaces the claim that Growth is only designed. Growth Phase 1 is built and tested locally; nothing was deployed at that date (Kiorly Clinic reached AWS on 24 and 25 Nov 2026, see the Rev 2.8 update); the gates are open.
- Key numbers refreshed: contracts 1.11.0, ADR-001 to ADR-047 (ADR-039 and ADR-040 Accepted; ADR-041 to ADR-047 Proposed), the verified test baseline of 24 Nov 2026.
- Volumes changed in Rev 2.4: KX-01 to KX-10, KX-12 to KX-15, KX-17 to KX-19, KX-21 to KX-24, KX-26 to KX-33 (see `_docs/DOCS_SYNC_MANIFEST.md`). Unchanged: KX-11, KX-16, KX-20, KX-25.
- Unchanged: strategy, brands, business model, governance, every financial figure.

**Rev 2.3 changes (kept for history):**
Kiorly suite adds Kiorly Nurse (an edition of Kiorly Clinic, ADR-031; providers now include physiotherapists and nurses, ADR-029). Home visits by doctors, physiotherapists and nurses become part of the ecosystem (ADR-030); new principle P12. Document map adds KX-23 Kiorly Nurse PRD (24 volumes).

## Key numbers (verified 23 Nov 2026; Rev 2.4 changes marked)
- Reference set: **35 volumes** (KX-00 to KX-34) plus the supplementary Pay volumes PAY-01 and PAY-02; decision log ADR-001 to ADR-059 (ADR-058 unused; ADR-059 Accepted 27 Nov 2026; ADR-041 to ADR-057 Proposed, see KX-01). Counts below were last recomputed on 23 Nov 2026 except where marked Rev 2.4.
- Code: **7 repositories** plus the workspace (contracts, platform, account, clinic, pharmacy, lab, kiorly). Commits since 19 Nov 2026 (git log of the local clones): contracts 23, platform 112, account 48, clinics-management 322 (branch kiorex, includes merges from main), pharmacy 60, lab 69, kiorly 19, workspace 34.
- Contracts `@kiorex/contracts` **1.11.0** (Rev 2.4; 1.10.0 and 1.11.0 are the additive Growth minors; 71 flag keys, 56 event schemas); notification layer tests 60, 100 % coverage of `src/notify`.
- Provider adapters: **8 kinds** (SMS, Email, WhatsApp, Payment, Push, Storage, Consent, AI), mock by default, real by configuration; **0** real vendors contacted.
- Demo data: **36** medical specialties, **2** LIVE doctors each (72), **12** demo patients, 108 demo bookings, home visits and nurse tenants.
- Tests: end-to-end suites 16/17/18 (staff app routes versus web) **47 + 30 + 34 = 111**, all passing on the 23 Nov re-run; Expo web per-role specs clinic 6, pharmacy 19, lab 20; patient app Jest **157** (re-run 23 Nov, all pass); staff app Jest **167** (re-run 23 Nov, all pass; two upgrade-request tests used a fixed date that aged out of the request window and now use a relative one).
- Not verified: real push delivery (APNs, FCM), a release build, the patient app on a device, any real vendor, any AWS deployment.
- Rev 2.4 test baseline, re-run 24 Nov 2026: contracts 276, Kiorex API unit 578, Clinic API unit 1,222, Passport 314, staff app 276, patient app 251, patient web 282, ops console 84. The edge-case sweep recorded 374 e2e passes and 33 skips on one stack; the internal penetration test closed 14 findings (28 security e2e tests).

## Contents
01 Executive summary · 02 The ecosystem at a glance · 03 Brand, domains and store accounts · 04 Operating principles · 05 Business model in one page · 06 Where we are and the critical path · 07 Lean governance and decision rights · 08 Document map · 09 How to use this set with Cursor and the team · 10 Glossary

## 01 Executive summary
Kiorex v2 turns a single 'all-in-one' healthcare super-app plan into a decoupled ecosystem: independent provider software that earns subscriptions, and a patient marketplace that earns on completed care — connected by contracts, not by a shared database.

Tiles: BRANDS 2 (Kiorex (patients) · Kiorly (providers)); PRODUCTS 5 (Marketplace · Clinic · Nurse · Pharmacy · Lab); KIORLY BUILD STEPS 108 (Clinic platform build sequence, Stages A–F); TO START EGP 0 (Lite tier · founding 180-day trial).

**Where we are.** Kiorly Clinic — the clinic management platform — is build-ready. The repository mshall/clinics-management already ships plans and entitlements, the trial engine, the 'pay the higher of subscription or commission, never both' settlement engine, the Kiorex marketplace connector (HMAC API, slot engine, holds, idempotent bookings, transactional outbox), Kiorly Pay rails (Paymob, Fawry, InstaPay, bank), clinical SOAP/Rx safety, WhatsApp messaging, and the Egypt market pack. Twenty-three items still need a human (Meta templates, pen-test, restore drill, Kiorex CI wiring, domains) — see KX17.

**What changes in v2.**
1. Kiorex stops trying to be the clinic system; it becomes the patient-side marketplace and orchestrator.
2. Provider software becomes the Kiorly suite — Kiorly Clinic, Kiorly Nurse, Kiorly Pharmacy, Kiorly Lab — each sellable on its own, each working when Kiorex is down.
3. One login (Kiorex Account) across everything, but no shared medical records.
4. Everything that is built ships enabled by default and can be switched off from the Kiorex super admin — globally, per country or per organization.
5. Monetization runs on two engines that reinforce each other: SaaS subscriptions and per-completed-care commissions, reconciled monthly so a provider never pays both.
6. Care happens in the clinic or at home: doctors, physiotherapists and nurses can all take home visits, with safety controls that are never switchable.

**What we ask of the reader.** Treat this set as the single reference. Where it disagrees with the 2025 PRD/BRD, the 2025 roadmap or the Kiorex v2 draft volumes of 19 Nov 2026, this set wins. Where it disagrees with the Kiorly repository, the repository wins for what is already built and this set wins for what is planned.

> **Note** Current status, 23 Nov 2026. All five backends, the patient app and the staff app run locally against mock providers and seeded demo data; nothing was deployed at that date (Kiorly Clinic reached AWS on 24 and 25 Nov 2026, see the Rev 2.8 update), no real vendor has been contacted and no launch gate is recorded by code. The staff mobile app is now one app, "Kiorly" (final name, ADR-037), covering Clinic, Nurse, Pharmacy and Lab sign-in entries (ADR-033, Proposed). Every outbound provider (SMS, email, WhatsApp, payments, push, storage, consent, AI) is ready for real URLs and credentials, and a shared notification layer (contracts 1.7.0) sits above the channel adapters (KX24). What remains is human: credentials, template approvals, PSP onboarding, push keys, store accounts, counsel and clinical sign-offs.

**DECISION** Strategic thesis: win the provider's daily workflow first (Kiorly Clinic, free to start), then route patient demand to those providers through Kiorex, and charge only when a new patient actually attends. Each new vertical (nursing, pharmacy, lab) repeats the pattern: software first, marketplace second.

## 02 The ecosystem at a glance
Figure 1: patient marketplace on top, independent provider SaaS below, shared packages and contracts underneath.
- Patients & families → Kiorex Marketplace (Kiorex app / web: discovery · booking (clinic or home) · Kiorex Pay · reviews · vault)
- Kiorex Account: OIDC identity (Passport)
- Marketplace → Kiorly: slots · holds · bookings · home visits | orders | test bookings; HMAC API + outbox webhooks
- KIORLY SUITE — provider software, sold independently: Kiorly Clinic (appointments · encounters · Rx · billing · home visits); Kiorly Nurse (edition of Clinic · care plans · MAR · dispatch); Kiorly Pharmacy (dispensing · inventory · POS); Kiorly Lab (accession · QC · result release)
- Shared commerce kernel, field-visit package & contracts — plans · entitlements · settlement · market packs · OpenAPI/events

| Product | Brand | Primary user | System of record for | Never owns |
|---|---|---|---|---|
| Kiorex Marketplace | Kiorex | Patients, caregivers | Search, booking intent, attribution, Kiorex Pay ledger, reviews, patient vault, patient address book | Appointments, encounters, stock, results |
| Kiorly Clinic | Kiorly | Doctors, dentists, physiotherapists, front desk, clinic owners | Appointments (in clinic and home), encounters, Rx, clinic billing, commission charges | Patient marketplace orders |
| Kiorly Nurse | Kiorly | Solo nurses, nursing agencies | Home visits, care plans, nursing records, medication administration (same database as Kiorly Clinic) | Prescriptions |
| Kiorly Pharmacy | Kiorly | Pharmacists, pharmacy owners | Catalogue, lots, dispensing, POS, stock | Prescriptions' clinical authorship |
| Kiorly Lab | Kiorly | Lab managers, technicians, phlebotomists | Orders, specimens, QC, released results | Clinical interpretation outside lab scope |
| Kiorex Account | Kiorex | Everyone | Login subject, credentials, sessions, memberships | Any medical data, professions or roles that grant chart access |

## 03 Brand, domains and store accounts
Naming and distribution decisions taken on 19 Nov 2026 and extended on 20 Nov 2026 (detail in KX19).

**Kiorex — patients**: the company, the patient marketplace and the patient app. Domain kiorex.com (AR/EN paths). Sign-in for all products: account.kiorex.com. Patients see care types (Doctors · Physiotherapy · Home nursing), never Kiorly product names.

**Kiorly by Kiorex — providers**: software suite Kiorly Clinic, Kiorly Nurse, Kiorly Pharmacy, Kiorly Lab. Marketing: kiorly.com/clinic · /nurse · /pharmacy · /lab. Apps: app.kiorly.com and nurse.kiorly.com; booking links kiorly.link.

**Store accounts**: One Apple Developer organization account and one Google Play organization account, held by the IP-holding legal entity. Apps by audience: Kiorex (patients), Kiorly (doctors, physiotherapists, nurses and clinic staff — the app shows the Kiorly Nurse edition when the active organization is a Nurse tenant); field apps only when a mobile workflow exists.

**RULE** Singular product names: Kiorly Nurse, Kiorly Lab, Kiorly Pharmacy. 'Labs' reads as an R&D division; 'Pharmacies' or 'Nurses' implies we operate them — regulated activities we do not perform.

## 04 Operating principles
Twelve rules.

| # | Principle | What it means in practice |
|---|---|---|
| P1 | Provider software must work without Kiorex | No Kiorly critical workflow calls Kiorex synchronously. Kiorex outage → marketplace degrades; clinics and nurses keep working. |
| P2 | One owner per fact | Appointment and home visit live in Kiorly; order intent and attribution live in Kiorex; results live in Kiorly Lab. Everything else is a projection with provenance. |
| P3 | Contracts before code | OpenAPI + event schemas versioned and pinned in both producer and consumer CI (NH019 wires Kiorex). |
| P4 | Pay the higher of, never both | Subscription vs Kiorex commission settled monthly; a busy provider's Kiorly becomes free (CR06). |
| P5 | Safety is never paywalled | Rx safety, audit, consent, records export, lab QC and home-visit safety are in every tier, including Lite and read-only. |
| P6 | Configuration, not forks | New country = new market pack (currency, tax, payment methods, data cell, templates, scope of practice), not a code branch. |
| P7 | Charge only on delivered value | Commission only for attended new patients from Kiorex channels; clinic's own booking link is commission-free; care-plan follow-up visits are never charged. |
| P8 | Honest AI | AI outputs labelled, human-signed, quota-gated by plan; no PHI in prompts without redaction and consent. |
| P9 | Records are the provider's | Dunning never blocks clinical read/export; offboarding export always available (SC05). |
| P10 | Evidence over assertion | Every number labelled Observed / Validated / Estimated / Proposed; decisions logged in KX01. |
| P11 | Ship ON, switch off centrally | Every built capability is live by default; the Kiorex super admin can turn it off globally, per country or per organization without a deploy (ADR-023). Launch-locked items wait for their gate; safety controls are never switchable. |
| P12 | Licensed people, in scope, safe at the door | Every listed provider is verified for their profession; software enforces scope of practice; home visits always carry the safety timer, SOS and address masking (ADR-029/030). |

## 05 Business model in one page
Dual engine. Figure 2 lifecycle: Sign up free → Activate (Lite or 180-day trial; 20 visits in 30 days) → List on Kiorex (verified, ≥80% profile) → Patients attend (EGP 40 per new patient) → Settle monthly max(subscription, commission) → Expand (seats · home · Nurse · Pharmacy · Lab).

| Engine | Unit | Egypt list price (validate in pilot) | Where defined |
|---|---|---|---|
| Kiorly Clinic — Pro | per clinician / month | EGP 1,299 monthly · EGP 999 billed annually | PL01 plan catalog |
| Kiorly Clinic — Clinic | per organization / month | EGP 3,499 incl. 5 clinicians · EGP 699 per extra | PL01 |
| Kiorly Clinic — Lite | commission only | EGP 0 subscription · Kiorex fees, EGP 100 minimum invoice | SB05 |
| Kiorly Nurse — Pro / Agency (Proposed) | per nurse / per agency | EGP 399 (299 annual) / EGP 1,999 incl. 10 nurses | KX23, KX12 |
| Kiorex commission (all professions) | attended new patient | EGP 40 flat placeholder; warning if >50% of lowest competitor | CR04 |
| Kiorly Pharmacy / Lab | per location / month | EGP 1,000 / EGP 1,800 base (test points) | KX12 |
| Marketplace (pharmacy / lab) | % of fulfilled order | 4% pharmacy · 8% lab test bookings (test points) | KX12 |

Base revenue (tiles, month labels 12/24/36 in order): EGP 0.54M (mostly trials converting) · EGP 4.1M · EGP 16.0M monthly (≈ USD 3.8M ARR). SEED CASH-OUT (BASE) M27; Series A window M15–M20.

**WATCH** All financial figures are model outputs from KX13 (driver-based, planning FX EGP 50 = USD 1). Estimated, not forecasts, until the Egypt pilot produces observed cohorts. Kiorly Nurse and home-visit revenue are not yet in the model (KX13 §03 lists the inputs to add).

## 06 Where we are and the critical path
Status by product on 20 Nov 2026.

| Product | Status | Evidence | Next gate |
|---|---|---|---|
| Kiorly Clinic | Build-ready | Stages A–E shipped on kiorly/launch; Phase 1b steps 101–108 partly shipped | Egypt pilot → public launch (KX17) |
| Kiorex Marketplace | Rebuild consumer side | Kiorly provider API, outbox and OpenAPI exist; 2025 kiorex-backend/web-app are prototypes | Patient MVP consuming Kiorly contract (KX03) |
| Kiorex Account | Decide & integrate | Kiorly has its own auth, MFA, sessions (AUTH_SESSIONS, SC04) | Managed OIDC IdP for patients first (KX04) |
| Professions & home visits | Specified | This set (KX05 §06–08, ADR-029/030) | Physio M7–9; home visits M10–12 after GHV1/2 |
| Kiorly Nurse | Specified | This set (KX23) | Discovery M7–9; pilot M13–15; GA M16–18 |
| Kiorly Pharmacy | Specified | This set (KX06) | Discovery: 15 pharmacy interviews; pilot month 13 |
| Kiorly Lab | Specified | This set (KX07) | Discovery: 15 lab interviews; pilot month 19 |

Figure 3 (critical path, month 1 = January 2027; detail KX18), rows: Kiorly Clinic pilot · GA; Kiorex patient MVP build · beta M4 · public; Kiorex Account (patients) OIDC; Professions + physio pack M7–9; Home visits (doctors, physio) M10–12; Kiorly Nurse disc · build · pilot M13 · GA M16–18 [extraction merges: "M79, M1012, disc · pilot M13 · GA M1618"]; Kiorly Pharmacy disc · build · pilot M13 · GA M16; Kiorly Lab build · pilot M19 · GA M21; Market 2 GCC pack · pilot M25; Series A raise.

### Build status at 23 Nov 2026
| Area | Status | Evidence / what remains |
|---|---|---|
| Kiorly Clinic and Nurse edition | Done | Built and running locally; demo tenants, home visits, care plans, nurse role |
| Kiorly staff app (Clinic, Nurse, Pharmacy, Lab entries) | Done (dev) | Dev builds on iOS simulator and Android emulator; e2e 16/17/18; release build and physical device Open |
| Patient app (Expo) | Done (dev) | Services, family visit status, push-tap routing, sign-out; Jest and tsc only, device check Open |
| Provider adapters (mock and real, all backends) | Done | Tested against a local fake server only |
| Notification layer (`@kiorex/contracts/notify` 1.7.0) | Done in platform; Planned in Passport, Lab, Pharmacy, Clinic | KX-24 §11 |
| Communications control plane (runtime templates and routing) | Planned (Proposed) | KX-24 §10 |
| Document storage growth: lifecycle, quotas, compression, retention | Planned (Proposed, ADR-036) | KX-25 |
| System architecture reference (all diagrams in one volume) | Done | KX-26 |
| Real vendor URLs and credentials (SMS, email, WhatsApp, PSP, consent, AI, storage) | Blocked | Human: contracts, templates, sender ids, PSP onboarding |

| Real push delivery (APNs, FCM, EAS project id) | Blocked | Human: keys and accounts; never observed |
| Store submissions (Apple, Google) | Blocked | Store accounts (KX-19); ADR-033 still Proposed |
| AWS deployment and secret injection | Blocked at 23 Nov 2026 (the Clinic was deployed on 24, 25 and 27 Nov) | Other products: founder approval; Passport Lambda secrets route missing |

### Build status at 24 Nov 2026 (Rev 2.4)
| Area | Status | Evidence / what remains |
|---|---|---|
| Growth Engine Phase 1 (13 packages) | Done locally; not deployed | KX-33 §04 lists each gap: Lighthouse unmeasured, device deep links unverified, real Passport popup for the widget, daily replay job, Pharmacy and Lab Growth tabs |
| Contracts 1.10.0 and 1.11.0 | Done | additive; vendored in platform, pharmacy and lab |
| Quick setup, Connect to Kiorex wizards, Kiorex tab front door, partner leads and alerts | Done locally | ADR-040; counsel-approved terms and real providers open |
| Telehealth, Clinic-owned peer-to-peer (ADR-039) | Done locally | no real call on devices; Cloudflare TURN key NEEDS_HUMAN |
| Kiorly Home, per-organisation default sign-in, back-channel logout, staff phone linking | Done locally | ADR-038; production Passport client, DNS and certificates open |
| Internal penetration test and edge-case sweep | Done; 14 and 24 defects fixed | external penetration test (NH017) still required |
| Staff app renamed Kiorly (repo `kiorly`) | Done | store registration NEEDS_HUMAN |
| Growth ADR-041 to ADR-047 | Proposed | no founder signature recorded |
| Legal gates (PDPL opinion, consent wording, marketing licence, provider terms) | Blocked, human | KX-33 §06; none recorded as satisfied |
| AWS deployment, DNS, store submissions | Clinic deployed on AWS (24, 25 and 27 Nov 2026); other products, DNS and store submissions blocked | founder approval for each step |

## 07 Lean governance and decision rights
| Decision class | Decides | Consulted | Evidence required |
|---|---|---|---|
| Strategy, capital, pricing | Mohamed El Shall (CEO / acting CTO) | Prof. Dr. Ahmed El Shall (CMO), finance advisor | KX12/13 update, pilot data |
| Clinical safety, templates, AI clinical use, scope of practice, home-visit safety | Prof. Dr. Ahmed El Shall (CMO) | Specialty advisory board (NH010) incl. physiotherapist reviewer and nursing advisor | Hazard log entry, sign-off record |
| Architecture, data boundaries | CEO / acting CTO | Lead engineers per repo | ADR in KX01 |
| Privacy, security, residency | CEO + external counsel | Security lead | Threat model, ROPA, counsel memo |
| New country | CEO | Local counsel, CMO | Market pack checklist (MARKET_GO_LIVE_TEMPLATE) |
| Release to production | Repo owner | QA lead | Green CI, golden flow, runbook |

**NOTE** When headcount passes 40 (KX18), split the CEO's architecture and security rights to a hired CTO and security lead; until then, three founders' signatures replace five councils.

## 08 Document map
35 volumes (KX00 to KX34) in eleven folders mirroring the Kiorex Drive structure (the Growth Engine set is folder 10). KX24 Notifications & Messaging Architecture was added on 23 Nov 2026; KX23 Kiorly Nurse PRD in Rev 2.3; KX25 and KX26 on 23 Nov 2026; KX27 to KX33 on 24 Nov 2026.

| ID | Folder | Document | Written as |
|---|---|---|---|
| KX00 | 00 Executive & Governance | Master Blueprint & Reading Guide | CEO |
| KX01 | 00 Executive & Governance | Decision Log & Architecture Decision Records | Chief Software Architect |
| KX02 | 01 BRDs | Ecosystem Business Requirements BRD | Chief Business Analyst |
| KX03 | 02 PRD | Kiorex Marketplace PRD | Chief Product Officer |
| KX04 | 02 PRD | Kiorex Account — Identity & Organizations PRD | Principal Identity Architect |
| KX05 | 02 PRD | Kiorly Clinic PRD (as built) | VP Product, Kiorly |
| KX06 | 02 PRD | Kiorly Pharmacy PRD | Head of Pharmacy Product |
| KX07 | 02 PRD | Kiorly Lab PRD | Head of Diagnostics Product |
| KX23 | 02 PRD | Kiorly Nurse PRD (edition of Kiorly Clinic) | Head of Home Care Product |
| KX08 | 03 Technical Documents | Target Architecture & Repository Design | Chief Software Architect |
| KX09 | 03 | Integration Contracts, Events & Money Flows | Principal Integration Architect |
| KX10 | 03 | Platform, DevOps & Security Engineering | CISO |
| KX21 | 03 | AWS Cloud Hosting & Infrastructure Reference | Principal Cloud Architect |
| KX22 | 03 | GitHub Repository Map & Build-Agent Handoff | Chief Software Architect |
| KX24 | 03 | Notifications & Messaging Architecture (shared notification layer, provider adapters) | Chief Software Architect |
| KX25 | 03 | Document Storage Growth, Cost Control & Retention (Proposed, ADR-036) | Chief Software Architect |
| KX26 | 03 | System Architecture Reference (all diagrams in one volume) | Chief Software Architect |
| KX11 | 03 / AI docs | AI Strategy, Architecture & Governance | Chief AI Officer |
| KX12 | 04 Financial Model & GTM | Monetization & Pricing Architecture | CRO |
| KX13 | 04 | 36-Month Financial Model & Unit Economics | CFO |
| KX14 | 04 | Go-to-Market & Marketing Plan | CMO |
| KX15 | 05 Risk & Compliance | Risk & Compliance Framework | Chief Risk & Compliance Officer |
| KX16 | 05 | Clinical Safety & Quality Framework | CMO |
| KX17 | 06 Kiorly | Kiorly Clinic Launch Readiness & Go-Live Plan | Launch Director / VP Engineering |
| KX18 | 07 Roadmap & Delivery | 36-Month Roadmap & Operating Model | COO |
| KX19 | 08 Brand, Domains & Accounts | Brand Architecture, Domains & Store Accounts | Chief Brand Officer |
| KX20 | 09 Pitch Deck | Investor Brief | CEO & CFO |
| KX27 | 10 Growth Engine | Growth & Patient Acquisition Engine PRD | Head of Product |
| KX28 | 10 | Growth Engine System Architecture | Chief Software Architect |
| KX29 | 10 | Patient Acquisition & Go-to-Market Strategy for Egypt | CMO |
| KX30 | 10 | Attribution, Referrals, Rewards & Commission Architecture | Chief Software Architect, CEO for money policy |
| KX31 | 10 | SEO, ASO & Organic Growth Strategy | Head of Growth and SEO |
| KX32 | 10 | Growth Analytics & Unit Economics Reference | Head of Finance |
| KX33 | 10 | Growth Engine Implementation Roadmap & Agent Handoff | Chief Software Architect |
| KX34 | 03 | Environment, Domain & Routing Standard (ADR-059) | Chief Software Architect |
| PAY01 | 03 | Kiorly Pay: the phased unified layer (supplementary) | Chief Software Architect |
| PAY02 | 03 | Payments integration runbook (supplementary) | Chief Software Architect |

Reading paths: Growth (1.5 h) KX27 §01 to §04 · KX30 §02 and §06 · KX28 §02 to §06 · KX33 §04 and §06 · KX29 §03 and §09 · KX32 §04 and §4.1. Security and launch (1 h) KX10 Rev 2.4 section · KX15 Rev 2.4 section · KX17 · _docs/LAUNCH_PREPARATION_GUIDE.md §11 and §12 · _docs/security/PENTEST_2026-11_REPORT.md. Messaging and providers (1 h) KX24 · KX09 · KX10 §08 · _docs/integrations/PROVIDER_GO_LIVE.md. Staff and patient mobile apps (1 h) KX01 ADR033 · KX05 §13 · KX23 · _docs/mobile/. Investor (30 min) KX20 · KX13 · KX14 · KX15. Engineer joining (2 h) KX08 · KX21 · KX09 · KX10 · KX05. Clinical/compliance (1 h) KX16 · KX15 · KX11 · KX17 go-live gates · KX23 nursing scope. Commercial team (1 h) KX12 · KX14 · KX19 · KX05 and KX23 capabilities. Build agent: KX22 · KX01 · KX08 · KX09 · KX21 · Product PRD for the repo.

## 09 How to use this set with Cursor and the team
- Cursor sessions: attach the relevant PRD (KX03…07, KX23) plus KX08/KX09. Kiorly work continues to follow Docs/kiorly-cursor-build-sequence.md in the repo; new repos get their own build sequence derived from these PRDs.
- Requirement IDs: each PRD uses stable IDs (e.g. KXM-BK-04, KP-INV-03, HV-SAF-01, KN-MAR-01). Tickets, commits and tests reference them.
- Status tags: Observed, Validated, Estimated, Proposed.
- Change control: a change that alters a decision in KX01 needs a new ADR row; anything else is a normal revision. Revision 2.3 (20 Nov 2026) added ADR-029…032 and revised the affected volumes.
- Review cadence: monthly for KX12/13/18 during the pilot; quarterly for the rest.

## 10 Glossary
| Term | Meaning |
|---|---|
| Higher-of settlement | Monthly invoice = max(subscription S, confirmed Kiorex commission C); the lower side is shown as an informational offset. |
| Chargeable Kiorex patient | Booked via KIOREX_MARKETPLACE or KIOREX_WHATSAPP, new to the tenant (24-month lookback on phone or national ID), and attended (in clinic or at home). |
| Founding cohort | First 500 paying clinics in Egypt (FOUNDING_EG): 180-day trial with activation rule, 24-month price lock. |
| Market pack | Per-country configuration: currency, timezone, tax, payment methods, data cell, templates, scope-of-practice matrix, commercial config. |
| Data cell | The hosting region a market's tenants live in (e.g. frankfurt, eu-central-1). |
| Outbox | Events written in the same DB transaction as the business change, delivered with HMAC and retries. |
| Kiorex Account | User-facing name of the shared identity service (internally 'Passport'). |
| Edition | A presentation of Kiorly Clinic for one audience (CLINIC or NURSE): own name, navigation, plans and modules over the same code and data. |
| Profession | Licensed discipline of a clinician (physician, dentist, physiotherapist, nurse); drives verification and scope of practice. |
| Home visit | An appointment whose visit type has serviceLocation = HOME; arrival geostamp = check-in. |
| Care plan | Recurring home services (e.g. dressing daily × 14 days) sold as a package; only the first attended visit of a new patient is commissionable. |

## What changed in this revision (23 Nov 2026)
- Reading guide extended with KX24 (notifications and messaging) and the mobile design pack; document count 24 to 25.
- Key numbers and a Done/Open/Planned/Blocked status table added from the repositories as they stand on 23 Nov 2026.
- Decision log now runs to ADR-035: ADR-033 (one staff app, tiered mobile entitlements, Proposed), ADR-034 (notification layer is a package, Accepted), ADR-035 (provider adapter contract, Proposed). Details in KX01.
- Unchanged: strategy, brands, business model, governance. Figures in KX12, KX13 and KX14 are the founder's and were not touched.
- Not verified: anything running on real vendors, real devices or AWS.

## Growth Engine update (24 Nov 2026)
Labels: **As-built** (in code today), **Approved target** (Accepted ADR or FD), **Proposed** (ADR-041 to ADR-047, unsigned), **Roadmap**, **Open decision**, **Regulatory dependency**. Full legend in KX-27. Source: `_docs/growth/` reports of 24 Nov 2026. Nothing here is implemented unless marked As-built.

- **New volumes (Rev 2.4; first drafted as Proposed on 24 Nov 2026, now status-verified):** KX-27 Growth and Patient Acquisition Engine PRD · KX-28 Growth Engine System Architecture · KX-29 Patient Acquisition and Go-to-Market Strategy for Egypt · KX-30 Attribution, Referrals, Rewards and Commission Architecture · KX-31 SEO, ASO and Organic Growth Strategy · KX-32 Growth Analytics and Unit Economics Reference · KX-33 Growth Engine Implementation Roadmap and Agent Handoff. The document count in section 08 therefore becomes 34 volumes (KX00 to KX33).
- **Document map additions:** all seven sit in folder "10 Growth Engine" (Drive upload deferred until implementation status is final). Written as: Head of Product (KX27), Chief Software Architect (KX28, KX30, KX33), CMO (KX29), Head of Growth and SEO (KX31), Head of Finance (KX32).
- **Reading path, Growth (1.5 h):** KX27 section 01 to 04 → KX30 sections 02 and 06 → KX28 sections 02 to 06 → KX33 sections 04 and 06 → KX29 sections 03 and 09 → KX32 section 04.
- **Decision log:** ADR-041 to ADR-047 remain Proposed (KX-01). ADR-039 was found in the Clinic repository and is Accepted (telehealth, KX-01 Rev 2.4); the numbering question is closed.
- **Critical path note:** the growth engine does not change the launch critical path; it adds Phase 1 work (84 engineer-days) that must land before marketing spend and before provider-led protection is promised in marketing copy.
- **Glossary additions:** Provider-led (a booking credited to a provider's own link, QR or widget; no Kiorex fee). Origin (`PROVIDER_LED`, `MARKETPLACE`, `UNATTRIBUTED`). Touchpoint, attribution decision, `lt` token, thin-page guard (see KX-30, KX-31).
- Rev 2.4: Phase 1 is built and tested locally; see the build status table in section 06 and KX-33 §04. Not verified: founder sign-off of any growth ADR; anything running outside the local stack.

## Rev 2.8 status and environment standard (27 Nov 2026, ADR-059 Accepted)

<!-- kpis -->
- **35** Volumes (KX-00 to KX-34) plus 2 Pay volumes
- **ADR-059** Accepted by the founder, 27 Nov 2026
- **1.13.0** Contracts tagged (registry publish deferred)
- **1** Product deployed (Kiorly Clinic, AWS, kx-test)

> **Status** Deployment, 27 Nov 2026. Only Kiorly Clinic is deployed, on AWS (account 990597228737, eu-central-1, environment kx-test): it was deployed on 24 and 25 Nov 2026 and the deploy of `main` succeeded on 27 Nov 2026. Kiorex, Passport, Pharmacy and Lab are not deployed. Where this volume says "nothing is deployed", it describes the date it was written and those four products.

<!-- kx-diagram: env-domain-map -->

> **Decision** ADR-059 is ACCEPTED by the founder (27 Nov 2026). Environment tags: kx-test = test, kx-pilot = pilot, kx-pro = prod. Pattern `<service>.<env>.<domain>`, production without the environment label. Canonical host list: `_docs/registry/service-url-registry.yaml`. Full standard: KX-34.

> **Decision** Hosting. The founder's initial decision for production is Huawei Cloud (Egypt data residency). Every environment is configurable through OpenTofu with a `provider_name = aws | huawei` switch, so test or pilot can move at any time. Huawei region availability for Egypt, residency and CBE rules are for the founder and counsel to verify; this set does not assert them.

> **Rule** Promotion rule (founder, 27 Nov 2026): before moving to the next environment, ask whether to carry the previous one over (identities, organisations, patients, bookings, files) or keep the two separate. Never promote data without that answer.

### Status board, 27 Nov 2026

| Area | Status | Evidence / what remains |
|---|---|---|
| Kiorly Clinic on AWS (kx-test) | Done | Deployed 24 and 25 Nov 2026; deploy of `main` succeeded 27 Nov 2026; real organisation Dr Ahmed Shall |
| Other products deployed | Blocked | Founder approval; OpenTofu tree validated, never applied |
| Environment, DNS and URL standard | Accepted | ADR-059; DNS, certificates and provisioning need the founder |
| Contracts 1.13.0 | Done | Tagged v1.13.0; registry publish deferred (scope owner); consumers use vendored tarballs |
| Commission policy, defaults, cash-transfer tender (LG-COM-20) | Done locally | Recommended default values are editable seeded defaults; counsel sign-off still NOT_REVIEWED |
| SB-05 listing pause | Resolved | Collection never pauses listing (26 Nov 2026) |
| Per-organisation partner credentials, signed statement query | Done locally | Platform side built; Clinic, Pharmacy and Lab clients still to send the query signature |
| Demo data | Done | Removed from the user interfaces and tagged for removal on request |
| Production-capable Passport IdP | Open | Cognito is the default; undecided |
| Counsel sign-off per market (CBE) | Open | Real-money modes blocked |

> **Needs human** Open founder decisions: production IdP, `app.kiorly.com` role, `book.*` and `kiorly.link`, real identities in the kx-test Passport, the contracts registry owner, Huawei region verification, NS delegation at the registrars.

