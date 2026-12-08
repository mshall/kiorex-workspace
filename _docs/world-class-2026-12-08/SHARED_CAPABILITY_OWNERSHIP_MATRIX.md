# Shared capability ownership matrix (World-Class v2)

**Date:** 2026-12-08 · **Status:** Wave 0 draft

| Capability | Owner package / programme | Consumers | v2 build locus | Duplicate forbidden? |
|---|---|---|---|---|
| Insurance core / RCM | E34 `@kiorex/engines` insurance-* | All verticals | Integrate | YES |
| Pay orchestration | Kiorly Pay / pay-contract | All verticals | Integrate | YES |
| Messaging | MessagingHub + `commsClient` | All | Integrate | YES |
| Provider onboarding | E09 + onboarding docs | All | Integrate | YES |
| Marketplace acquisition | ADR-110 engines | Clinic + evaluate-only others | Integrate | YES |
| Inventory FEFO | `inventory-core` | Dental/Rad/Nurse; Pharmacy domain | Extend | YES (logic) |
| KPI formulas | KVF `reporting` | Dental/Rad/Pharmacy/… | Extend with FI IDs | Prefer shared |
| Ledger accountant export | `ledger-export` | Products | Extend | YES |
| Credential expiry | `credential-expiry` | Products | Extend | YES |
| Object store / malware | `object-store` + providers | Products | Extend | YES |
| Financial Intelligence metrics | **NEW** engines `business-metrics` (planned 0.18) | All vertical FI centers | Shared | YES |
| Business problem detection / actions | **NEW** engines + workflow/task reuse | All | Shared | YES |
| AI Business Advisor | Existing AI infra + restricted tools | Owners/finance roles | Shared | YES |
| Lab analyzer gateway | `kiorly-lab` | Lab only | Vertical | N/A |
| Radiology DICOM edge | `kiorly-radiology` | Rad (+ Dental ImagingPort) | Vertical + port | No new PACS |
| Dental odontogram / perio | `kiorly-dental` | Dental + staff app | Vertical | N/A |
| Nurse field / EVV | Clinic Nurse edition | Staff app | Clinic edition | N/A |
