# Overview and product map

*Handbook 01 of 12. Status as of 1 Dec 2026. Source of truth for code is the code and its tests; this handbook summarises and points to the deep documents.*

## What this is

Kiorex and Kiorly form one healthcare ecosystem for Egypt (one live market, multi-market capable):

- **Kiorex** is the patient side: a marketplace to find verified doctors and book live slots, **Kiorex Pay** (payment orchestration; licensed partners process funds, Kiorex holds none), **Kiorex Passport** (shared sign-in), the patient record vault and the ops console.
- **Kiorly** is the provider side: **Clinic** (with a Nurse edition), **Pharmacy**, **Lab**, **Radiology**, **Dental** and one staff mobile app. Each Kiorly product works on its own, with its own database, and connects to Kiorex only through versioned contracts.

Founder and single decision maker: Mohamed Shall. Brand: Kiorex indigo `#3730A3`, ocean `#0369A1`, coral pulse `#E8735E` (lines and highlights only).

## Product map

```mermaid
flowchart LR
  PASS["Kiorex Passport<br/>one sign-in,<br/>MFA policy"]
  subgraph KX["Kiorex (patients)"]
    MKT["Marketplace and booking"]
    PAY["Kiorex Pay: orchestration only"]
    VAULT["Record vault and patient app"]
  end
  subgraph KL["Kiorly (providers)"]
    CLI["Clinic and Nurse"]
    PHA["Pharmacy"]
    LAB["Lab"]
    RAD["Radiology"]
    DEN["Dental"]
  end
  MKT ~~~ PAY ~~~ VAULT
  CLI ~~~ PHA ~~~ LAB ~~~ RAD ~~~ DEN
  PASS --- KX
  KX <-->|"versioned events, signed REST, outbox"| KL
  PASS -.-> KL
```

Shared packages (contracts, erx-core, patient-identity, pay-contract, engines) are vendored into every product as tarballs.

| Product | Repository | Status (1 Dec 2026) |
|---|---|---|
| Kiorly Clinic (+ Nurse edition) | `clinics-management` | BUILT. **Live on AWS** at commit `aa197ff5` for one real pilot organisation; its data is never touched by development. Deploys on every push to `main`. |
| Kiorex platform (marketplace, ops, patient app) | `kiorex-platform` | BUILT; runs on the **kx-test** host. Mock providers. |
| Kiorex Passport | `kiorex-account` | BUILT; hosted on kx-test with the dev IdP. Production IdP choice is a founder decision. |
| Kiorly Pharmacy, Lab | `kiorly-pharmacy`, `kiorly-lab` | BUILT; on kx-test. Never deployed through their own `deploy.yml` (would create paid infrastructure). |
| Kiorly Radiology, Dental | `kiorly-radiology` | BUILT; flags OFF; Dental is BETA (ADR-095). Not deployed. |
| Staff app, patient app | `kiorly`, `kiorex-platform/apps/mobile` | BUILT; simulator pass 1 Dec; no real-device or store run yet. |
| Shared packages | `kiorex-contracts`, `kiorex-erx-core`, `kiorex-patient-identity`, `kiorex-pay-contract`, `kiorex-engines` | BUILT and tested; consumed as vendored tarballs. |

## Status vocabulary (used in every document)

| Label | Meaning |
|---|---|
| BUILT | Code exists, tested in its repo, pushed. Not the same as deployed or validated outside the repo. |
| FIXTURE_TESTED | Tested against recorded fixtures or a local mock server; no live counterpart was used. |
| SIMULATED | A built-in simulator stands in (analyzers, PSPs, WhatsApp, modalities). Output is synthetic. |
| OFF | Built, but a flag or mode keeps it disabled. |
| UNVERIFIED | Depends on a human, vendor, regulator or counsel and has not been checked. |
| NOT BUILT | Planned or documented only. |

## Hard rules (founder decisions)

1. No tax-authority integration of any kind (no ETA, ZATCA, FTA). VAT only as lines on Kiorly's own invoices.
2. Every third-party provider defaults to MOCK. Real mode needs a second approver and fails closed.
3. Never invent prices, fees, commission numbers or legal wording. Unset means no charge.
4. Patient credit and provider credit are separate closed-loop ledgers. No money wallet. Kiorex holds no funds.
5. eRx is **never** described as integrated with a national system or legally valid. Controlled-drug eRx stays blocked.
6. No deploy, no `tofu apply`, no AWS change without the founder's explicit say-so. Clinic changes go to both `kiorex` and `main`.
7. the real pilot clinic's live data is never touched. Secrets never appear in docs, git or chat.

## Where the programme stands

```mermaid
pie showData
  title Phase 0 initial state of 55 items (50 engines + 5 verticals)
  "Mature" : 11
  "Enhancement required" : 24
  "Partial" : 12
  "Duplicated" : 4
  "Foundation" : 2
  "Blocked" : 1
  "Missing" : 1
```

Phase 0 verdict: **NO-GO for an unconditional baseline** (gates F and G not passed); **conditional continuation** of the existing Egypt pilot with restricted features off. Details: handbook 10.

## Reading order

| If you are | Read |
|---|---|
| The founder | 01, 09 (what only you can do), 10 (verdict) |
| A new engineer or agent | 01, 02, 04, then `../LLM_HANDOFF.md` |
| Counsel or compliance | 05, 06, 10 |
| Operations | 04, 08 |
