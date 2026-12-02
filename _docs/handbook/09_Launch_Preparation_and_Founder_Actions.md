# Launch preparation and founder actions

*Handbook 09 of 12. Status as of 1 Dec 2026. The authoritative, row-by-row list is `../LAUNCH_PREPARATION_GUIDE.md` (sections 1 to 18); this page is the map. If they differ, the guide wins.*

## Go-live order

```mermaid
flowchart TB
  subgraph Prepare["Prepare"]
    A["1 Production account decision"] --> B["2 Domains and certificates"] --> C["3 Apply infrastructure, staging first"] --> D["4 Secrets and providers in staging, sandbox-verify each"] --> E["5 Passport clients"]
  end
  subgraph Prove["Prove and launch"]
    F["6 Staging soak, all e2e suites"] --> G["7 Counsel and sign-offs"] --> H["8 Store accounts, builds, listings"] --> I["9 Record real gate evidence"] --> J["10 Production"]
  end
  Prepare --> Prove
```

## Who closes what

```mermaid
flowchart TB
  subgraph F["Founder"]
    F1["Huawei account and region checks"]
    F2["Real providers: PSP, WhatsApp, SMS, e-mail, push"]
    F3["Passport MFA switch; production IdP"]
    F4["Pilot clinic prescriber gate: OFF, WARN, ENFORCE"]
    F5["Store accounts, Apple Team ID, Android fingerprints"]
    F6["Deploy and live-Clinic decisions; pricing"]
  end
  subgraph C["Counsel"]
    C1["eRx legal meaning, server signature"]
    C2["Commissions and funds flow; licensed PSP"]
    C3["PDPL, consent texts, retention"]
    C4["Online medicine sales memo"]
  end
  subgraph V["Vendors and regulators"]
    V1["PACS, modality, Edge listener"]
    V2["Real analyzers, LOINC licence"]
    V3["Google OAuth client, Meta templates"]
    V4["Facility licences, viewer classification"]
  end
  subgraph E["Engineering"]
    E1["Real-environment restore and load tests"]
    E2["Adopt remaining reference engines"]
    E3["Deduplicate money, outbox, audit, flag code (G-01 to G-08)"]
    E4["Investigate rollback"]
  end
```

## Founder actions to perform later

| # | Item | Why only the founder |
|---|---|---|
| 1 | Approve each paid or outward step: KMS key for eRx, Huawei account, real providers | Cost and legal exposure |
| 2 | Pilot clinic prescriber gate: set WARN, trial, review, only then ENFORCE (separate step); never change the organisation's data | Live clinic; needs a human sign-in |
| 3 | Passport MFA policy for the pharmacist role of the demo organisation: switch off per recommendation, second approver | Policy change with two approvers |
| 4 | Secret values by the secret-store commands (never in chat or git) | Credentials |
| 5 | Registrar steps (NS records, DNS) and Apple, Google and Meta accounts | Account ownership |
| 6 | Company e-mail: Google Workspace trial ends 11 Dec 2026; cancel before then to avoid the annual commitment, or keep it | Commitment |
| 7 | Ask carry-over or separate before each environment promotion | Founder rule |
| 8 | Counsel instructions on each OPEN-COUNSEL row of handbook 05 | Legal |
| 9 | Send the data-processing counsel pack (handbook 06, "Counsel pack: data processing by the communication and payment layers"; PDF `Kiorex_Kiorly_06_Counsel_Pack_Data_Processing.pdf` in the Drive folder "Kiorex v2") to counsel; collect answers to its ten questions and the DPA clause list before any real messaging or payment provider is switched on (ADR-101). For counsel review, not legal advice | Legal; contracts with Meta, SMS operators, AWS, Google, Apple, Expo, PSPs |

## Programme status (1 Dec 2026)

| Area | State | Needs (owner) |
|---|---|---|
| eRx signing and verification | BUILT, flags OFF, no key | KMS key, SDK wiring, counsel (founder, counsel) |
| Lab engine | BUILT; analyzers SIMULATED or FIXTURE_TESTED | Real analyzers, LOINC, pathologist, regulator, signature provider |
| Radiology and Dental as products | BUILT, flags OFF, Dental BETA | See handbook 03 |
| PACS DICOMweb, Drive export | FIXTURE_TESTED, flags OFF | Vendor PACS, Google OAuth client |
| Provider configuration layer | BUILT, FIXTURE_TESTED on local mocks | Secrets, sandboxes, templates, second approver, counsel |
| Identity engine | BUILT and merged, not deployed | Deploy decision, PDPL counsel, OCR hosting |
| Mobile apps | Simulator pass 1 Dec | Real devices, Android, store submission |
| Environments | kx-test on AWS; Huawei not provisioned | Huawei account, region checks |
