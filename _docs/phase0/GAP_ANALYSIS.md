# Phase 0 gap analysis (wave 0, 30 Nov 2026)

## 1. Prioritised gaps (all additive, none started)

| # | Gap | Engines | Owner suggestion | Launch-blocking? |
|---|---|---|---|---|
| 1 | Money primitives copied: PSP adapters in 4 repos, outbox x4, flag gate x3, audit x3, subscription adapter x2 (ADR-096 G-01..G-08). Consolidate into shared packages, one at a time, with byte-identity tests first | E30 E46 E06 E48 E33 | platform/pay session | No, but financial-risk drift |
| 2 | Inbox/idempotent consumer present only in Clinic; DLQ only in Lab; no controlled replay found anywhere | E46 | events work | Needed for the "retry and replay" scenario |
| 3 | No shared ABAC/policy engine; Clinic roles vs Lab/Pharmacy permissions | E02 | auth | No |
| 4 | Cross-product tenant-isolation and consent-revocation test suite absent as one suite | E03 E19 | QA | Gate C |
| 5 | AI: no agent/model registry, evaluation harness, tool permission model; one prompt-injection reference | E42 | AI | Gate E if any AI enabled; keep clinical AI disabled |
| 6 | FHIR export not in Clinic; ICD/SNOMED service absent | E12 E20 | interop | No |
| 7 | Observability: no workspace-wide OTel/SLO/alerting | E50 | SRE | Gate F |
| 8 | Backup/restore, rollback and launch-capacity load test not executed on kx-test | E50 gate F | SRE | Yes (Gate F) |
| 9 | Data residency/cross-country transfer controls: 12 Clinic / 9 platform files mention it; no policy engine | E08 E07 | arch | Before Saudi/UAE |
| 10 | Home Care PoC and mock country (W7) not built; KVF has a SCAFFOLD reference vertical (Home Physiotherapy) and Dental as measured second example | V-ext | arch | No |
| 11 | RAG/knowledge engine missing | E43 | AI | No (P0-B) |
| 12 | Regulatory readiness matrix not written | all | founder + counsel | Gate G |

## 2. File-presence heuristic (non-test source files per product)

Files with matches. Not proof of quality.

| Signal | Clinic | Platform | Pharmacy | Lab | Radiology | Account |
|---|---|---|---|---|---|---|
| source files | 1384 | 989 | 912 | 802 | 93 | 134 |
| ledger | 46 | 72 | 46 | 28 | 3 | 0 |
| idempotency | 130 | 197 | 103 | 77 | 22 | 8 |
| DLQ | 0 | 0 | 0 | 3 | 0 | 0 |
| inbox dedupe | 5 | 0 | 0 | 0 | 0 | 1 |
| hash-chain/tamper | 4 | 6 | 5 | 5 | 3 | 0 |
| locking/exclusion | 19 | 32 | 12 | 8 | 13 | 2 |
| FHIR | 0 | 2 | 0 | 20 | 2 | 0 |
| DICOM | 0 | 0 | 0 | 0 | 15 | 0 |
| HL7 | 0 | 0 | 0 | 39 | 1 | 0 |
| circuit breaker | 0 | 17 | 0 | 3 | 0 | 0 |
| rate limit | 37 | 44 | 14 | 16 | 3 | 6 |
| consent | 98 | 144 | 83 | 68 | 16 | 12 |

## 3. Blockers

| Blocker | Severity | Owner | Workaround |
|---|---|---|---|
| Dr Ahmed gate rollout, Passport MFA switch | High | Founder (human sign-in) | none; documented in launch guide s16 |
| Real PSP, SMS, WhatsApp providers (FD-04) | High | Founder | mock adapters; never simulate success |
| Commission/funds-flow legal arrangement | High (gate D, G) | Counsel | engine stays disabled |
| eRx legal validity and controlled drugs | High (gate G) | Counsel | fail-closed defaults; no "integrated"/"valid" marketing |
| Huawei Egypt production target decision | Medium | Founder | AWS kx-test only |
