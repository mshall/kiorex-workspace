# Consent-based patient marketplace acquisition — gap analysis (6 Dec 2026)

Evidence labels: COMPLETE | PARTIAL | NOT INTEGRATED | MISSING | DUPLICATED | UNSAFE | N/A.  
**Do not confuse with provider onboarding (ADR-109 / OB-\*).**

Source: code + docs review 6 Dec 2026; explore agents; `_docs/identity/PATIENT_IDENTITY.md`; Clinic `patient-identity/`; platform identity-link + growth; ADR-102/097/101/109.

## Executive verdict

| Area | Verdict |
|---|---|
| Local patient registration (care) | **COMPLETE** (Clinic); **PARTIAL** other verticals |
| Consent-based **Kiorex marketplace** invitation after Kiorly registration (Modes A–D) | **MISSING** as a shared product capability (engine scaffold ADR-110 started 6 Dec) |
| Forced / silent marketplace account creation | **N/A / correctly absent** |
| Kiorly independence from Kiorex | **COMPLETE** for essential care paths (UNVERIFIED for every edge) |
| Identity matching / duplicate prevention (tenant-local) | **PARTIAL → COMPLETE-ish** via `@kiorex/patient-identity` + Clinic (FIXTURE_TESTED) |
| Federated KiorlyPatientLink + MARKETPLACE_SHARING | **PARTIAL** (Clinic emit + Kiorex consume ADR-102; not all verticals) |
| Growth booking attribution | **PARTIAL** (exists; not the registration-invite funnel) |
| Pilot-ready automated acquisition | **BLOCKED** (missing P0 wiring + counsel + flags) |

## Capability matrix

| Capability | Status | Evidence |
|---|---|---|
| Clinic patient registration | COMPLETE | `apps/api/src/patients/`, register wizard; integration suites |
| Pharmacy/Lab/Rad/Dental patient/customer create | PARTIAL | Each product has intake; identity match adopted per PATIENT_IDENTITY.md |
| Nurse (Clinic edition) registration | PARTIAL | Same Clinic paths with edition scope |
| `@kiorex/patient-identity` matcher / NID / tokens | PARTIAL | Public repo; FIXTURE_TESTED; OCR/speech not production |
| Clinic registration invites (WhatsApp/SMS/email) | PARTIAL | `registration-invites.service.ts` → **clinic** `/register/:token`, not Kiorex activation |
| Clinic QR self-registration | PARTIAL | Registration links + public page; key secrets / launch gates |
| Kiorex Health Passport | PARTIAL | Platform issue/redeem; provider scan X; flag gated |
| MARKETPLACE_SHARING consent grant/revoke | PARTIAL | Clinic outbox + Kiorex `identity-link-events.service.ts` (ADR-102); G-P0-02 historically contested — Clinic e2e claims emit |
| Invitation permission UI for marketplace | MISSING | No Mode C permission capture on staff register |
| Secure Kiorex activation token / landing | MISSING | Deep-link `/invite/<providerCode>` is growth provider invite, not patient activation from Kiorly chart |
| Async invitation via MessagingHub | NOT INTEGRATED | Hub exists (ADR-101); no marketplace-activation purpose wired |
| Identity resolution at activation (existing account) | PARTIAL | Passport OTP + link flows exist; no shared acquisition state machine until ADR-110 |
| Auto-merge on phone alone | correctly absent / guarded | Shared-phone overrides; duplicate merge rules (Clinic) |
| Provider operating modes A–D config | MISSING → PARTIAL | Engine defaults 6 Dec; no product config UI yet |
| Attribution NEW vs EXISTING link | PARTIAL | Growth booking attribution; engine `classifyAttribution` added; not wired to Kiorly invite funnel |
| Funnel analytics (invite→activate→first txn) | MISSING | Clinic onboarding analytics are clinic-registration metrics |
| Pharmacy/Lab/Rad/Dental Mode C | MISSING | |
| Historical bulk invite | correctly absent | Must stay OFF (`historicalPatientInvitationsEnabled: false`) |
| Country packs for acquisition | MISSING | Market packs exist; acquisition rules not added |
| Counsel / PDPL gate | BLOCKED (human) | Launch-locked growth consent flags already counsel-gated |

## Modes A–D today

| Mode | Today |
|---|---|
| A Standalone | Default reality for most tenants; no marketplace invite path |
| B Connected, no auto acquisition | Partner/marketplace listing possible; no automated patient invite |
| C Consent-based automated | **MISSING** |
| D Patient-initiated | Health Passport / booking links / growth provider codes **adjacent**; no unified activation from Kiorly chart QR branded for marketplace account |

## Shared engine map (reuse)

| Concern | Owner | Action |
|---|---|---|
| Match / NID / blind index | `@kiorex/patient-identity` | Reuse |
| Consent check/ledger primitive | `@kiorex/engines` `consent` | Reuse + purpose codes in acquisition engine |
| Acquisition eligibility + FSM | `@kiorex/engines` `patientMarketplaceAcquisition` | **NEW (ADR-110)** |
| Messaging | MessagingHub / product outbox | Reuse |
| Authn | Passport (`kiorex-account`) | Reuse |
| Link + relay gate | `KiorlyPatientLink` + ADR-102 | Extend consumers; do not replace |
| Booking CAC attribution | Growth attribution | Keep separate; add invite-funnel metrics later |
| Provider onboarding | ADR-109 | **Out of scope** |

## P0 build order (MVP freeze)

1. Pure engine + tests (done 6 Dec, FIXTURE_TESTED when `platform` tests green).
2. Contracts: launch-locked flags + event schemas (additive).
3. Clinic adapter: evaluate eligibility after register (no-op when OFF); durable invitation table; permission UI; async invite via hub; activation landing on Kiorex.
4. Kiorex: redeem activation token → OTP → consent → create or link → attribution.
5. Roll same contracts to Pharmacy → Lab → Radiology → Dental → Nurse edition.
6. E2E matrix (§24) on private stack; never real patients.

## Explicit non-goals for P0

- Auto-create Kiorex accounts on register.
- Bulk historical invites.
- AI auto-consent or auto-merge.
- Competitor cross-sell from originating provider charts.
- New monolithic acquisition microservice.
