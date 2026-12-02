# Security, compliance and regulatory matrix

*Handbook 05 of 12. Status as of 1 Dec 2026. Engineering view only: **nothing here is a statement of legal compliance.** Deep documents: `../phase0/REGULATORY_READINESS_MATRIX.md`, `../security/PENTEST_2026-11_REPORT.md`, `../security/PHASE34_PERFORMANCE.md`, `../rev23/KX-10_Platform_DevOps_Security.md`, `../rev23/KX-15_Risk_Compliance_Framework.md`.*

## Technical controls

| Control | Status |
|---|---|
| Tenant isolation: organisation scoping on every model, structural test on Clinic, Pharmacy, Lab; row-level security in Radiology and Dental | BUILT, tested locally |
| AES-GCM decrypt passes `authTagLength: 16` everywhere (Clinic, platform, Lab, Pharmacy) | Shipped 1 Dec 2026 |
| API containers run as non-root (Clinic, platform); Lab and Pharmacy web images use nginx-unprivileged | Shipped 1 Dec 2026 |
| GitHub Actions pinned to commit SHAs (platform, patient-identity) | Shipped |
| Database TLS verification (`DB_SSL_VERIFY=true`, Clinic, bundled RDS CA) | Opt-in, **OFF by default**; Prisma CLI did not enforce a CA in a local test, so `migrate deploy` TLS stays **unverified** |
| MFA policy: optional by default; proposed by one ops admin, approved by another; TOTP or user-verifying passkey per role, type or organisation | BUILT; the Passport MFA switch is founder-only |
| Provider real-mode gate: second approver, fail closed | BUILT |
| No tax-authority integration; guard tests | VERIFIED-TECH |
| Secrets by reference only; none in git, docs or chat | Rule; a published-demo-TOTP incident (27 Nov) was cleaned and history rewritten, see `../security/OLD_DEMO_TOTP_SECRETS.md` |
| Internal white-box penetration test (24 Nov 2026) | Findings fixed with regression tests; **an external pentest is still required before launch** |

## Gate G in one picture

```mermaid
flowchart LR
  subgraph Tech["Technical side (engineering)"]
    T1["Restricted capabilities disabled or fail-closed"]
    T2["Consent paths and audit built"]
    T3["Guard tests: no tax authority, AI off"]
  end
  subgraph Human["Human side (owners)"]
    H1["Counsel: eRx validity, funds flow, PDPL, e-signature"]
    H2["Regulator: facility licences, PACS and device validation"]
    H3["Clinical: sign-off of rules, radiologist policy"]
    H4["Founder: real providers, MFA switch, gate rollout"]
  end
  Tech --> G["Gate G<br/>technical side met,<br/>NOT PASSED"]
  Human --> G
```

## Regulatory readiness matrix (Egypt, summary)

Status key: VERIFIED-TECH, BUILT, OPEN-COUNSEL, OPEN-REGULATOR, OPEN-CLINICAL, OPEN-FOUNDER, OPEN-PARTNER.

| Area | Technical status | Open item (owner) |
|---|---|---|
| Personal data (Law 151/2020 per repo register) | BUILT: records of processing, breach runbook, consent in code | DPO, filings, licences (counsel, founder) |
| Hosting cell and cross-border | BUILT: tenant-to-cell registry, market immutable (ADR-060) | Approval; Egypt production host decision (regulator, founder) |
| Health-data consent | BUILT | Arabic privacy notice review (counsel) |
| Doctor licence verification | BUILT, manual with audit | Syndicate channel (founder) |
| Medical advertising | BUILT (policy) | CMO approval (clinical) |
| **Electronic prescriptions** | VERIFIED-TECH (library: 51 tests); controlled always blocked, fail-closed, 10-year retention floor | Written confirmation of legal validity (counsel). **Never market eRx as integrated or legally valid** |
| Pharmacy dispensing, online sales | BUILT | Counsel memo before online sales |
| Laboratory | BUILT; Lab suites not re-run this wave | Facility licences (customers); clinical sign-off |
| Radiology | VERIFIED-TECH (about 250 tests; PACS hardware not validated) | Modality and PACS validation; radiologist policy |
| Dental | BUILT, flags off | Clinical review |
| Payments, wallets, funds flow | BUILT; 123 pay tests green; no money held | Licensed-PSP agreements; counsel on settlement and commission |
| Tax and invoicing | VERIFIED-TECH guard tests; e-invoicing **not claimed** | Adviser confirmation |
| Messaging | BUILT on mock providers | Real provider contracts (FD-04) |
| Data processing for message delivery and payments (ADR-101: Kiorex delivers for every Kiorly tenant) | BUILT: 7-day recipient purge in the hub and every product outbox, no content in logs or events | OPEN-COUNSEL: controller and processor roles, cross-border transfers, provider DPAs; ten questions in the handbook 06 counsel pack (counsel, founder) |
| AI | VERIFIED-TECH: manifest forces DISABLED; AI never issues prescriptions | Clinical safety committee; evaluation harness missing |
| Security assurance | BUILT; no new scans this wave | Independent pentest, SAST, SCA, container scans (founder) |
| Retention and deletion | BUILT in five product areas | Legal retention periods (counsel) |

Saudi Arabia and the UAE are named for counsel only; every row there is NOT-APPLICABLE-YET and carries no interpretation.

## Features that stay off

Controlled-drug eRx; eRx marketed as legally valid or integrated; commission and revenue sharing; real payouts; clinical AI; Home Care proof of concept; dental and radiology flags; WhatsApp AI receptionist; any real PSP until licensed arrangements are confirmed.
