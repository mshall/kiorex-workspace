# Provider onboarding checkpoint — refreshed 5 Dec 2026

**Audience:** any AI agent continuing Kiorex/Kiorly work.  
**Canonical handoff:** `_docs/LLM_HANDOFF.md` §2 / §11–12.  
**Rule:** one E09 composition (`@kiorex/engines` `providerOnboarding`) — do **not** invent a second credentialing engine.

## GitHub tips (5 Dec)

| Repo | Branch | Tip | Notes |
|---|---|---|---|
| `kiorex-workspace` | `main` | tip after this docs push | backlog + founder decision list |
| `kiorex-platform` | `main` | `38324ec7` | OB-10,14,15,18-hide,19,21,35,36 + wave2 DEFs; flags OFF |
| `kiorly-pharmacy` | `main` | tip after OB-26 setup-plan push | engines 0.14.0; credential events OFF; Connect steps from pack |
| `kiorly-lab` | `main` | `c9bbc85` | OB-27/28 DONE |
| `kiorly-radiology` | `main` | `f40c98f` | OB-29 + OB-32 DONE |
| `kiorly-dental` | `main` | `fd91897` | OB-30 DONE |
| `clinics-management` | `main` + `kiorex` | main `558357ea` / kiorex `ab9df504` | OB-22–25 DONE; engines 0.14.0; contracts 1.78.0; always `[skip ci]` on Clinic `main` |

## Wave 3 product status (evidence in `COMPLETION_BACKLOG_2026-12-04.json`)

| Item | Owner | Status |
|---|---|---|
| OB-22 flag ON-04 strip + document-intelligence | close-clinic | DONE, FIXTURE_TESTED, flag OFF |
| OB-23 adviceFor + solo/physio mapping | close-clinic | DONE, FIXTURE_TESTED |
| OB-24 PRVER → ProviderCredentialStatusChanged | close-clinic | DONE, FIXTURE_TESTED, flag OFF |
| OB-25 org-import receiver flag gate | close-clinic | DONE, FIXTURE_TESTED, flag OFF |
| OB-26 Pharmacy helper + events + pack-driven steps | close-pharmacy | DONE, FIXTURE_TESTED, flag OFF |
| OB-27/28 Lab credentials + events | close-lab | DONE |
| OB-29 Radiology Connect + handshake + events | close-rad-dental | DONE, FIXTURE_TESTED; live Passport UNVERIFIED |
| OB-30 Dental Connect + events | dental-prod | DONE, FIXTURE_TESTED |
| OB-31 staff app onboarding | mobile-sync | DONE, FIXTURE_TESTED, flag off by default |
| OB-32 shared tour (KVF) | close-rad-dental | DONE, FIXTURE_TESTED |
| OB-10 KYC/KYB (mocks) | close-platform | DONE, FIXTURE_TESTED; live APIs = OB-38 |
| OB-14 applicant portal | close-platform | DONE, FIXTURE_TESTED, flag OFF |
| OB-15 ops center | close-platform | DONE, FIXTURE_TESTED, flag OFF |
| OB-18 listing hide | close-platform | DONE, FIXTURE_TESTED; product emit/consume still open |
| OB-19 funnel KPIs | close-platform | DONE, FIXTURE_TESTED |
| OB-21 provisioning + Mode D | close-platform | DONE, FIXTURE_TESTED, flags OFF; mock ports |
| OB-35 AI consultant | close-platform | DONE, FIXTURE_TESTED, flag OFF (checklist when OFF) |
| OB-36 provider success | close-platform | DONE, FIXTURE_TESTED; nudges locked |

## Risk assessment closure (5 Dec)

See [`RISK_CLOSURE_2026-12-05.md`](./RISK_CLOSURE_2026-12-05.md) (from `ONBOARDING_VERIFICATION_2026-12-04.md` §4).

| Defects | Status |
|---|---|
| N-1, N-2, N-3 (code), N-4, N-6, N-7, N-8, N-9 | **CLOSED** |
| N-5 | **CODE CLOSED** — counsel content residual (OB-03) |
| D-0, D-1, D-3 | FIXED |
| D-2 | **OPEN** — founder branch protection (OB-20 docs only) |

## Still open (not closable by product-only work)

- Platform: OB-10 KYC/KYB, OB-14 portal, OB-15 exception ops, OB-17 Passport invite contract, OB-18 consume product credential events + catalog hide, OB-19 KPIs, OB-21 provisioning from approved applications
- E2E: OB-33/34 Modes A–D × verticals + exception catalogue
- Human gates: live EMS/EDA/MOH, Meta WhatsApp templates, G-XP-01 live Radiology Passport, counsel on Provider Passport share + N-5 pack content, founder CI branch protection (D-2)

Fixtures never production-approve credentials.
