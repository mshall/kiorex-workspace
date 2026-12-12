# Architecture overview, current state and target state

Date 12 Dec 2026. Spec section 53. Labels: BUILT, FIXTURE_TESTED, OFF, PLANNED, UNVERIFIED, NEEDS_HUMAN. Nothing here says a prescription is legally valid in any market, or that any government system, trust provider or regulator has approved or integrated with Kiorly.

## 1. Purpose

Kiorly turns a prescription from a visit record into a verifiable, closed-loop document: a doctor prepares and signs it, a patient holds it, a pharmacist verifies and dispenses against it, and every step leaves audit evidence. Egypt is first; Saudi Arabia and the UAE are supported only as policy skeletons (every value UNVERIFIED).

Design rules (see also `README.md` in this folder): fail closed on unknown policy; AI never signs, prescribes, substitutes or dispenses; signed content is immutable; providers are mock until a verified sandbox and agreement exist; every flag is OFF until a per-org gate; migrations are additive.

## 2. Current state (12 Dec 2026)

| Area | State | Where |
|---|---|---|
| Clinic prescription snapshot (canonical JSON + SHA-256, chain by version) | BUILT, live in the pilot | Clinic `clinical/rx-snapshot.ts` |
| Server-side signature at issue (L2, KMS-injected signer, detached JWS) | BUILT, OFF (no key exists) | `ERX_SIGNING_RUNBOOK.md`, erx-core `signer.ts` |
| Public QR verification page and PDF | BUILT (PDF is not a signed container) | Clinic `rx-share.controller.ts` (`public/rx/verify/:token`) |
| Hand-off to Pharmacy by event, consent-gated | BUILT | Clinic `rx-share.service.ts`, Pharmacy `prescriptions` module |
| Pharmacy intake, verification queue, partial fills, refills, transfers, controlled register | BUILT | Pharmacy `modules/prescriptions`, `dispensing` |
| Digital Trust Engine (provider port, lifecycle, router, verifier lattice, mock) | BUILT, FIXTURE_TESTED, mock only, not wired (WP1, PR 76) | workspace `platform/engines/digital-trust-*.ts` |
| Four state machines, `rx.v2`, signed-content binding, projections (erx-core 0.5.0) | BUILT, FIXTURE_TESTED; library, no flag (WP2) | `kiorly-erx-core` PR 1 (legacy repo and package names are documented migration debt) |
| Clinic doctor signing sessions, enrolment, revocation | BUILT, FIXTURE_TESTED, OFF (`ERX_DOCTOR_SIGNING`, `ERX_LIFECYCLE_V2`); services only, no HTTP or UI; not wired into issue | Clinic PRs 144, 145 |
| Clinical safety unification, override evidence, AI guard | BUILT, FIXTURE_TESTED; Clinic flag `CLINICAL_SAFETY_V2_ENABLED` OFF; rules UNREVIEWED (WP3) | workspace PR 68, Clinic |
| Country policy engine, modes A to E, mock national gateway, Egypt matrix | BUILT, FIXTURE_TESTED; all values UNVERIFIED (WP7, PR 70) | workspace `platform/engines/country-policy-*.ts` |
| Threat model, event catalogue (34 new schemas), SLO and analytics guard | BUILT, docs and schemas; no producer emits yet (WP9) | workspace PR 73, contracts PR 6 |
| Verification gateway with eight verdicts, entitlement ledger, delivery gates | PLANNED (WP4, WP5 in progress) | |
| FHIR mappers, doctor and patient UX, scenario suite | PLANNED (WP8, WP6, WP11) | |
| Any real provider, certificate, timestamp authority, national gateway | none; NEEDS_HUMAN (see `03_EXTERNAL_DEPENDENCY_REGISTER.md`) | |

Gaps that matter today: a signature on an issued prescription is a platform integrity control (server key), not a personal electronic signature by the doctor; the PDF is not a signed container; there is no cross-pharmacy dispensing ledger, so two pharmacies could both act on one prescription; no real national or trust-provider integration exists.

## 3. Target state

```mermaid
flowchart LR
  Doctor[Doctor in Clinic] -->|rx.v2 snapshot, hash| Sess[Signing session]
  Sess -->|route by policy| Router[Provider router]
  Router --> Prov[(Trust provider: mock now)]
  Prov -->|evidence| Ver[Verifier lattice]
  Ver -->|SIGNED only with verified evidence| Clinic[Clinic: issue]
  Clinic -->|signed event, no clinical content on bus| Plat[Platform: verification gateway and patient wallet]
  Plat -->|QR, verdicts| Patient
  Patient -->|choose pharmacy, consent| Pharm[Pharmacy workstation]
  Pharm -->|reserve, commit| Ledger[Dispensing entitlement ledger]
  Ledger --> Plat
  Pol[Country policy engine] -. decides modes, gates .-> Router
  Pol -. decides .-> Pharm
  Nat[National gateway port: UNAVAILABLE until an agreement] -. mode E only .-> Plat
```

Target properties:

1. **Signing is a session, not a flag.** SIGNED needs provider evidence that the verifier accepts and that binds the exact document hash, session and doctor (BUILT in the engine and erx-core; wiring into Clinic issue is PLANNED and waits on policy and a real or sandbox provider).
2. **Four machines, fifteen visible statuses.** Signing, validity, dispensing and fulfilment are separate; `deriveStatus` folds them for display (BUILT).
3. **One ledger for dispensing.** A reservation, commit, release and correction API with idempotency keys so concurrent pharmacies cannot over-dispense (PLANNED, WP5).
4. **Eight-verdict verification** with audience projections: public sees authenticity facts only; pharmacists see what dispensing needs; delivery sees almost nothing (projections BUILT in erx-core; gateway PLANNED, WP4).
5. **Policy decides.** Country, drug class, mode and delivery are policy inputs; unknown means deny (BUILT, fixtures UNVERIFIED).
6. **Events carry no clinical content**; audit chain on every state change (schemas BUILT; producers PLANNED).
7. **National integration only through a port** that answers UNAVAILABLE per operation until a written agreement and verified documentation exist (BUILT as mock).

## 4. Components and owners

| Component | Repo (workspace folder) | Package |
|---|---|---|
| Kiorly Clinic API and web | `clinics-management` (repo kiorly-clinic) | WP2, WP3, WP4, WP6 |
| Kiorly Pharmacy API, web, staff screens | `kiorly-pharmacy` | WP5 |
| Kiorly Marketplace platform (patient vault, relay, verification, ops) | `kiorex-platform` (repo kiorly-marketplace) | WP4, WP6, WP9 |
| Kiorly staff app and patient apps | `kiorly`, mobile | WP6 |
| Engines (trust, policy, safety, AI guard, SLO, analytics) | `platform/engines` | WP1, WP3, WP7, WP9 |
| Prescription library | `kiorex-erx-core` (repo kiorly-erx-core; legacy folder and package names) | WP2 |
| Event schemas | `kiorex-contracts` (repo kiorly-contracts) | WP9 |
| Identity and step-up | Kiorly Passport (`kiorex-account`) | NEEDS_HUMAN: step-up choice |

Legacy identifiers appear above only because folders, repos and the `@kiorex/*` package scope, the `kxrx2` token and the `/.well-known/kiorex-erx/jwks.json` path still exist. They are migration debt, not naming to copy.
