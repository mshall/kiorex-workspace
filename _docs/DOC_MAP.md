# Document map: old file to new location

Written 1 Dec 2026 with the documentation consolidation. Paths are relative to the workspace root; `_docs/` prefixes are omitted inside `_docs`. **Git history keeps every removed file** (`git log --diff-filter=D --name-only`, then `git show <commit>^:<path>`).

## New structure

- `_docs/handbook/` holds the 12 numbered handbook documents with diagrams. `_docs/pdf/published/` holds five PDFs built from them (`cd _docs/pdf && node handbook.mjs`).
- Engine folders (`lab`, `radiology`, `dental`, `erx`, `identity`, `environments`, `mobile`) now hold one engine or architecture document, one status document, plus runbooks or manuals.
- Unchanged on purpose: `adr/` (all ADR files), `rev23/` (KX volumes and PAY volumes), `phase0/` (owned by the Phase 0 programme), `LLM_HANDOFF.md`, `LAUNCH_PREPARATION_GUIDE.md`, `registry/`, `test-flow/` (evidence screenshots), `telehealth/`, `security/`, `pdf/` generator, `scripts/adr-new.sh`.

## Added 12 Dec 2026: Digital Trust programme documents

New folder `_docs/erx/digital-trust/` (programme README, matrix, backlog, dependency register, gates, documentation index) with subfolders `architecture/`, `partners/`, `runbooks/`, `guides/`, `trust-engine/`, `compliance/`, `events/`, `security/`. Nothing was moved or removed; `_docs/erx/ERX_STATUS.md` and `ERX_SIGNING_RUNBOOK.md` point to it.

## Merged into a new document (old file to target)

| Old file | New location |
|---|---|
| `_docs/lab/LAB_ARCHITECTURE.md` | `_docs/lab/LAB_ENGINE.md` |
| `_docs/lab/LAB_OWNERSHIP_AUTHORITY.md` | `_docs/lab/LAB_ENGINE.md` |
| `_docs/lab/LAB_REGULATORY_ARCHITECTURE.md` | `_docs/lab/LAB_ENGINE.md` |
| `_docs/lab/LAB_FHIR_MAPPING.md` | `_docs/lab/LAB_ENGINE.md` |
| `_docs/lab/LAB_GATEWAY.md` | `_docs/lab/LAB_ENGINE.md` |
| `_docs/lab/LAB_GATEWAY_THREAT_MODEL.md` | `_docs/lab/LAB_ENGINE.md` |
| `_docs/lab/LAB_HARDWARE_COMPATIBILITY.md` | `_docs/lab/LAB_ENGINE.md` |
| `_docs/lab/LAB_HARDWARE_MATRIX.md` | `_docs/lab/LAB_ENGINE.md` |
| `_docs/lab/LAB_AI_ROADMAP.md` | `_docs/lab/LAB_ENGINE.md` |
| `_docs/lab/LAB_FINAL_REPORT.md` | `_docs/lab/LAB_STATUS.md` |
| `_docs/lab/LAB_READINESS_MATRIX.md` | `_docs/lab/LAB_STATUS.md` |
| `_docs/lab/LAB_GAP_ANALYSIS.md` | `_docs/lab/LAB_STATUS.md` |
| `_docs/lab/LAB_BACKLOG.md` | `_docs/lab/LAB_STATUS.md` |
| `_docs/lab/LAB_FOUNDER_DECISIONS.md` | `_docs/lab/LAB_STATUS.md` |
| `_docs/lab/LAB_DR_AHMED_GATE_ROLLOUT.md` | `_docs/lab/LAB_STATUS.md` |
| `_docs/lab/manuals/README.md` | `_docs/lab/LAB_MANUALS.md` |
| `_docs/lab/manuals/ADMINS.md` | `_docs/lab/LAB_MANUALS.md` |
| `_docs/lab/manuals/DOCTORS.md` | `_docs/lab/LAB_MANUALS.md` |
| `_docs/lab/manuals/PATIENTS.md` | `_docs/lab/LAB_MANUALS.md` |
| `_docs/lab/manuals/STAFF.md` | `_docs/lab/LAB_MANUALS.md` |
| `_docs/radiology/RAD_PRODUCT_ARCHITECTURE.md` | `_docs/radiology/RAD_PRODUCT_ARCHITECTURE.md` |
| `_docs/radiology/RAD_PACS_DRIVE_INTEGRATION.md` | `_docs/radiology/RAD_PRODUCT_ARCHITECTURE.md` |
| `_docs/radiology/HOW_TO_ADD_A_VERTICAL.md` | `_docs/radiology/RAD_PRODUCT_ARCHITECTURE.md` |
| `_docs/radiology/RAD_AI_AGENTS.md` | `_docs/radiology/RAD_PRODUCT_ARCHITECTURE.md` |
| `_docs/radiology/RAD_COMPLETION_REPORT.md` | `_docs/radiology/RAD_STATUS.md` |
| `_docs/radiology/RAD_GAP_ANALYSIS.md` | `_docs/radiology/RAD_STATUS.md` |
| `_docs/radiology/RAD_BACKLOG.md` | `_docs/radiology/RAD_STATUS.md` |
| `_docs/radiology/RAD_EXTERNAL_ITEMS.md` | `_docs/radiology/RAD_STATUS.md` |
| `_docs/radiology/RAD_FOUNDER_DECISIONS.md` | `_docs/radiology/RAD_STATUS.md` |
| `_docs/radiology/RAD_TRACEABILITY.md` | `_docs/radiology/RAD_STATUS.md` |
| `_docs/radiology/RAD_TEST_RESULTS.md` | `_docs/radiology/RAD_STATUS.md` |
| `_docs/radiology/RAD_DENTAL_MOBILE_AND_GAPS.md` | `_docs/radiology/RAD_STATUS.md` |
| `_docs/dental/DENTAL_PRODUCT_GUIDE.md` | `_docs/dental/DENTAL_PRODUCT_GUIDE.md` |
| `_docs/dental/DENTAL_DIAGRAMS.md` | `_docs/dental/DENTAL_PRODUCT_GUIDE.md` |
| `_docs/dental/DENTAL_GOLDEN_PATH_METRICS.md` | `_docs/dental/DENTAL_PRODUCT_GUIDE.md` |
| `_docs/dental/DENTAL_COMPLETION_REPORT.md` | `_docs/dental/DENTAL_STATUS.md` |
| `_docs/dental/DENTAL_FINAL_REPORT.md` | `_docs/dental/DENTAL_STATUS.md` |
| `_docs/dental/DENTAL_GAP_ANALYSIS.md` | `_docs/dental/DENTAL_STATUS.md` |
| `_docs/erx/ERX_GAP_ANALYSIS.md` | `_docs/erx/ERX_STATUS.md` |
| `_docs/erx/ERX_BACKLOG.md` | `_docs/erx/ERX_STATUS.md` |
| `_docs/identity/PATIENT_IDENTITY_DELIVERY_REPORT.md` | `_docs/identity/PATIENT_IDENTITY.md` |
| `_docs/identity/PATIENT_IDENTITY_GAP_ASSESSMENT.md` | `_docs/identity/PATIENT_IDENTITY.md` |
| `_docs/environments/ENVIRONMENT_STRATEGY.md` | `_docs/environments/ENVIRONMENTS.md` |
| `_docs/environments/PILOT_ENVIRONMENT_STRATEGY.md` | `_docs/environments/ENVIRONMENTS.md` |
| `_docs/environments/ENVIRONMENT_CONFIGURATION_STANDARD.md` | `_docs/environments/ENVIRONMENTS.md` |
| `_docs/environments/DNS_AND_DOMAIN_ARCHITECTURE.md` | `_docs/environments/ENVIRONMENTS.md` |
| `_docs/environments/INTERNATIONAL_DOMAIN_ROUTING.md` | `_docs/environments/ENVIRONMENTS.md` |
| `_docs/mobile/README.md` | `_docs/mobile/MOBILE_STATUS_AND_TESTING.md` |
| `_docs/mobile/APP_SYNC_MATRIX_2026-12-01.md` | `_docs/mobile/MOBILE_STATUS_AND_TESTING.md` |
| `_docs/mobile/RISKS_AND_OPEN_QUESTIONS.md` | `_docs/mobile/MOBILE_STATUS_AND_TESTING.md` |
| `_docs/mobile/STORE_POLICY_NOTE.md` | `_docs/mobile/MOBILE_STATUS_AND_TESTING.md` |
| `_docs/guides/MOBILE_TESTING_GUIDE.md` | `_docs/mobile/MOBILE_STATUS_AND_TESTING.md` |
| `_docs/guides/STAFF_APP_COVERAGE.md` | `_docs/mobile/MOBILE_STATUS_AND_TESTING.md` |
| `_docs/UI_REVIEW.md` | `_docs/design/UI_UX_REVIEW.md` |
| `_docs/UI_UX_REVIEW_ALL_2026-11-28.md` | `_docs/design/UI_UX_REVIEW.md` |
| `_docs/UI_UX_REVIEW_CDO_2026-11-28.md` | `_docs/design/UI_UX_REVIEW.md` |
| `_docs/UI_UX_REVIEW_KIOREX_LANDING_2026-11-28.md` | `_docs/design/UI_UX_REVIEW.md` |
| `_docs/UI_UX_REVIEW_LANDING_2026-11-28.md` | `_docs/design/UI_UX_REVIEW.md` |
| `_docs/UI_UX_REVIEW_PASSPORT_2026-11-28.md` | `_docs/design/UI_UX_REVIEW.md` |
| `_docs/briefs/VIDEO_PROMPT_KIOREX.md` | `_docs/growth/VIDEO_PROMPTS.md` |
| `_docs/briefs/VIDEO_PROMPT_KIORLY.md` | `_docs/growth/VIDEO_PROMPTS.md` |
| `infra/tofu/docs/DEPLOY_LOG_kx-test.md` | `infra/tofu/docs/DEPLOY_LOG.md` |
| `infra/tofu/docs/DEPLOY_LOG_kx-test_hardening.md` | `infra/tofu/docs/DEPLOY_LOG.md` |
| `infra/tofu/docs/DEPLOY_LOG_kx-test_mfa.md` | `infra/tofu/docs/DEPLOY_LOG.md` |
| `infra/tofu/docs/DEPLOY_LOG_kx-test_sweep.md` | `infra/tofu/docs/DEPLOY_LOG.md` |
| `infra/tofu/docs/DEPLOY_LOG_kx-test_closing.md` | `infra/tofu/docs/DEPLOY_LOG.md` |
| `infra/tofu/docs/DEPLOY_LOG_kx-test_clinic_access.md` | `infra/tofu/docs/DEPLOY_LOG.md` |
| `_docs/architecture/SYSTEM_DIAGRAMS.md` | `_docs/handbook/02_Architecture_and_Diagrams.md` |
| `_docs/architecture/STRATEGIC_PLATFORM_ARCHITECTURE.md` | `_docs/handbook/02_Architecture_and_Diagrams.md` |
| `_docs/architecture/CAPABILITY_OWNERSHIP_MATRIX.md` | `_docs/handbook/02_Architecture_and_Diagrams.md` |
| `_docs/architecture/ARCHITECTURE_STANDARDS_AND_GUARDRAILS.md` | `_docs/handbook/02_Architecture_and_Diagrams.md` |
| `_docs/architecture/GOLDEN_PATH.md` | `_docs/handbook/02_Architecture_and_Diagrams.md` |

## Moved (content unchanged)

| Old file | New location |
|---|---|
| `_docs/KX_TEST_COST_RIGHTSIZING_PLAN.md` | `_docs/environments/KX_TEST_COST_RIGHTSIZING_PLAN.md` |
| `_docs/DESIGN_SYSTEM_KIOREX_KIORLY.md` | `_docs/design/DESIGN_SYSTEM.md` |
| `_docs/PROVIDER_GO_LIVE.md` | `_docs/integrations/PROVIDER_GO_LIVE.md` |
| `_docs/PASSPORT_ENTRY_CONTRACT.md` | `_docs/integrations/PASSPORT_ENTRY_CONTRACT.md` |
| `_docs/SEO_PLAYBOOK.md` | `_docs/growth/SEO_PLAYBOOK.md` |
| `_docs/growth/GROWTH_COMPETITIVE_RESEARCH.md` | `_docs/research/GROWTH_COMPETITIVE_RESEARCH.md` |
| `_docs/briefs/ERX_REGULATORY_RESEARCH_2026-11-29.md` | `_docs/research/ERX_REGULATORY_RESEARCH.md` |
| `_docs/briefs/REFERENCE_CATALOGUES_MOH_RESEARCH_2026-11-28.md` | `_docs/research/REFERENCE_CATALOGUES_MOH_RESEARCH.md` |

## Removed (superseded, historical, or a copy of an authoritative file elsewhere)

| Old file | Why |
|---|---|
| `_docs/lab/LAB_CONTINUATION.md` | agent continuation notes; superseded by LAB_STATUS.md and handbook 03 |
| `_docs/radiology/RAD_CONTINUATION.md` | agent continuation notes; superseded by RAD_STATUS.md |
| `_docs/briefs/ENV_DOMAIN_STANDARD_BRIEF.md` | brief; superseded by rev23/KX-34 and environments/ENVIRONMENTS.md |
| `_docs/mobile/DEVICE_TEST_REPORT_2026-11-20.md` | dated report; superseded by MOBILE_STATUS_AND_TESTING.md |
| `_docs/mobile/STAFF_ROLES_E2E_REPORT_2026-11-21.md` | dated report; superseded by MOBILE_STATUS_AND_TESTING.md |
| `_docs/mobile/APP_SYNC_MATRIX_2026-11-30.md` | dated report; superseded by MOBILE_STATUS_AND_TESTING.md |
| `_docs/CHANNEL_CONFIGURATION.md` | copy of the authoritative file in kiorex-platform/Docs (same name) |
| `_docs/CONFIGURATION_CATALOG.md` | copy of the authoritative file in kiorex-platform/Docs (same name) |
| `_docs/INTEGRATION_GO_LIVE_RUNBOOK.md` | copy of the authoritative file in kiorex-platform/Docs (same name) |
| `_docs/INTEGRATION_RUNBOOK_MESSAGING.md` | copy of the authoritative file in kiorex-platform/Docs (same name) |
| `_docs/INTEGRATION_RUNBOOK_PAYMENTS.md` | copy of the authoritative file in kiorex-platform/Docs (same name) |
| `_docs/PAYMENTS_UNIFIED_LAYER.md` | copy of the authoritative file in kiorex-platform/Docs (same name) |
| `_docs/growth/GROWTH_PHASE1_WORK_PACKAGES.md` | delivered work packages; scope lives in rev23/KX-27..KX-33 and growth/W9 evidence |
| `_docs/growth/GROWTH_PHASE2_4_WORK_PACKAGES.md` | delivered work packages; scope lives in rev23/KX-27..KX-33 and growth/W9 evidence |
| `_docs/KX-19_Brand_Domains_Store_Accounts.md` | Rev 2.2 copy; superseded by rev23/ of the same KX number |
| `_docs/KX-00_Master_Blueprint.md` | Rev 2.2 copy; superseded by rev23/ of the same KX number |
| `_docs/KX-20_Investor_Brief.md` | Rev 2.2 copy; superseded by rev23/ of the same KX number |
| `_docs/KX-06_Kiorly_Pharmacy_PRD.md` | Rev 2.2 copy; superseded by rev23/ of the same KX number |
| `_docs/KX-09_Integration_Contracts_Events_and_Money_Flows.md` | Rev 2.2 copy; superseded by rev23/ of the same KX number |
| `_docs/KX-17_Kiorly_Clinic_Launch_Readiness.md` | Rev 2.2 copy; superseded by rev23/ of the same KX number |
| `_docs/KX-04_Kiorex_Account_Identity_PRD.md` | Rev 2.2 copy; superseded by rev23/ of the same KX number |
| `_docs/KX-13_Financial_Model_Unit_Economics.md` | Rev 2.2 copy; superseded by rev23/ of the same KX number |
| `_docs/KX-14_GTM_Marketing_Plan.md` | Rev 2.2 copy; superseded by rev23/ of the same KX number |
| `_docs/KX-10_Platform_DevOps_Security.md` | Rev 2.2 copy; superseded by rev23/ of the same KX number |
| `_docs/KX-16_Clinical_Safety_Quality.md` | Rev 2.2 copy; superseded by rev23/ of the same KX number |
| `_docs/KX-08_Target_Architecture_and_Repositories.md` | Rev 2.2 copy; superseded by rev23/ of the same KX number |
| `_docs/KX-24_Notifications_and_Messaging_Architecture.md` | Rev 2.2 copy; superseded by rev23/ of the same KX number |
| `_docs/KX-12_Monetization_Pricing.md` | Rev 2.2 copy; superseded by rev23/ of the same KX number |
| `_docs/KX-07_Kiorly_Lab_PRD.md` | Rev 2.2 copy; superseded by rev23/ of the same KX number |
| `_docs/KX-05_Kiorly_Clinic_PRD.md` | Rev 2.2 copy; superseded by rev23/ of the same KX number |
| `_docs/KX-01_Decision_Log_ADRs.md` | Rev 2.2 copy; superseded by rev23/ of the same KX number |
| `_docs/KX-18_Roadmap_Operating_Model.md` | Rev 2.2 copy; superseded by rev23/ of the same KX number |
| `_docs/KX-11_AI_Strategy_Architecture_Governance.md` | Rev 2.2 copy; superseded by rev23/ of the same KX number |
| `_docs/KX-22_GitHub_Repo_Map_Build_Agent_Handoff.md` | Rev 2.2 copy; superseded by rev23/ of the same KX number |
| `_docs/KX-03_Kiorex_Marketplace_PRD.md` | Rev 2.2 copy; superseded by rev23/ of the same KX number |
| `_docs/KX-02_Ecosystem_Business_Requirements.md` | Rev 2.2 copy; superseded by rev23/ of the same KX number |
| `_docs/KX-21_AWS_Cloud_Hosting_Infrastructure.md` | Rev 2.2 copy; superseded by rev23/ of the same KX number |
| `_docs/KX-23_Kiorly_Nurse_PRD.md` | Rev 2.2 copy; superseded by rev23/ of the same KX number |
| `_docs/KX-15_Risk_Compliance_Framework.md` | Rev 2.2 copy; superseded by rev23/ of the same KX number |
| `_docs/CHANGES_2.2_to_2.3.md` | dated report, dry run or superseded plan; facts carried into handbook, launch guide or ADRs |
| `_docs/CHANGES_2026-11-23_contracts_policy.md` | dated report, dry run or superseded plan; facts carried into handbook, launch guide or ADRs |
| `_docs/CHANGES_2026-11-23_telehealth_p2p_kiorex_side.md` | dated report, dry run or superseded plan; facts carried into handbook, launch guide or ADRs |
| `_docs/FINAL_TEST_REPORT.md` | dated report, dry run or superseded plan; facts carried into handbook, launch guide or ADRs |
| `_docs/FINAL_VERIFICATION_REPORT.md` | dated report, dry run or superseded plan; facts carried into handbook, launch guide or ADRs |
| `_docs/TEST_REPORT_2026-11-27.md` | dated report, dry run or superseded plan; facts carried into handbook, launch guide or ADRs |
| `_docs/E2E_FULL_PASS_2026-11-28.md` | dated report, dry run or superseded plan; facts carried into handbook, launch guide or ADRs |
| `_docs/UPGRADE_2026-11_REPORT.md` | dated report, dry run or superseded plan; facts carried into handbook, launch guide or ADRs |
| `_docs/DOCS_SYNC_MANIFEST.md` | dated report, dry run or superseded plan; facts carried into handbook, launch guide or ADRs |
| `_docs/AGENT_ONBOARDING_PROMPT.md` | dated report, dry run or superseded plan; facts carried into handbook, launch guide or ADRs |
| `_docs/CLINIC_FIRST_DEPLOY_DRYRUN.md` | dated report, dry run or superseded plan; facts carried into handbook, launch guide or ADRs |
| `_docs/AWS_DEV_ENV_PLAN.md` | dated report, dry run or superseded plan; facts carried into handbook, launch guide or ADRs |
| `_docs/COMPLETENESS_MATRIX.md` | dated report, dry run or superseded plan; facts carried into handbook, launch guide or ADRs |
| `_docs/FOUNDER_DECISIONS.md` | dated report, dry run or superseded plan; facts carried into handbook, launch guide or ADRs |
| `_docs/KIORLY_OPS_ROLE_SPLIT_DECISION.md` | dated report, dry run or superseded plan; facts carried into handbook, launch guide or ADRs |
| `_docs/prompts/CURSOR_PROMPT_document_storage_growth.md` | agent prompt; superseded by rev23/KX-25 |
| `_docs/autopilot/*` | removed (agent queue prompts, all executed) |
| `_docs/guides/KIOREX_KIORLY_SCENARIO_TEST_GUIDE.html` | stale generated output (27-28 Nov); replaced by the handbook PDFs in _docs/pdf/published/ |
| `_docs/guides/KIOREX_LAUNCH_SETUP_GUIDE.html` | stale generated output (27-28 Nov); replaced by the handbook PDFs in _docs/pdf/published/ |
| `_docs/guides/KIOREX_LAUNCH_SETUP_GUIDE.pdf` | stale generated output (27-28 Nov); replaced by the handbook PDFs in _docs/pdf/published/ |
| `_docs/guides/MOBILE_TESTING_GUIDE.html` | stale generated output (27-28 Nov); replaced by the handbook PDFs in _docs/pdf/published/ |
| `_docs/guides/MOBILE_TESTING_GUIDE.pdf` | stale generated output (27-28 Nov); replaced by the handbook PDFs in _docs/pdf/published/ |
| `_docs/guides/mobile/MOBILE_TESTING_GUIDE.pdf` | stale generated output (27-28 Nov); replaced by the handbook PDFs in _docs/pdf/published/ |
| `_docs/guides/golive/Kiorex_Market_GoLive_Egypt.pdf` | stale generated output (27-28 Nov); replaced by the handbook PDFs in _docs/pdf/published/ |
| `_docs/guides/golive/shots/*` | removed (screenshot inputs; regenerate with the capture scripts) |
| `_docs/guides/scenario-guide/assets/*` | removed (screenshot inputs; regenerate with the capture scripts) |

## Not documents, left alone

- `_docs/test-flow/` (706 evidence screenshots plus 13 notes), `_docs/mobile/screenshots-*`, `_docs/radiology/img/`, `_docs/guides/shared`, and the capture and build scripts in `_docs/guides/golive` and `_docs/guides/scenario-guide` (their generated PDFs, HTML and screenshot inputs were removed; regenerate with the capture scripts when a live stack is available).

## Repositories (1 Dec 2026, second pass)

Product repositories keep Docs files that code, tests or CI read by path (for example `check-docs.mjs`, `CHANNEL_CONFIGURATION.md`, `RAD_RUNBOOKS.md`, integration-registry runbooks). Unreferenced duplicates were merged into themed files, the README was reduced to a landing page with a status block (full text in `Docs/OVERVIEW.md`), and links were fixed. Doc checks run: Pharmacy and Lab `scripts/check-docs.mjs`, staff app `check-store-limits.mjs`, Clinic no-tax-authority doc assertions.

| Repo | Doc files before | After | What changed |
|---|---|---|---|
| clinics-management | 162 | 163 | README slim, full text in `Docs/PROJECT_OVERVIEW.md` |
| kiorex-platform | 64 | 51 | 18 files merged into `ARCHITECTURE`, `PRODUCT_AREAS`, `OPERATIONS`, `TESTING`; README slim; `OVERVIEW.md` |
| kiorly-lab | 34 | 25 | 13 merged into `PRODUCT_AREAS`, `OPERATIONS`, `TESTING`; README slim |
| kiorly-pharmacy | 25 | 20 | 9 merged likewise; README slim |
| kiorex-account (Passport and sites) | 25 | 19 | 8 merged into `IDENTITY`, `TESTING` |
| kiorly (staff app) | 21 | 17 | 7 merged into `ARCHITECTURE`, `STORE`, `TESTING` |
| kiorex-contracts | 12 | 10 | test guide and upgrade notes merged into `USAGE` |
| kiorly-radiology, kiorex-erx-core, kiorex-patient-identity, kiorex-pay-contract | 9, 1, 2, 1 | unchanged | already small; status blocks present |

Not reduced to 3 to 6 files: files referenced from source comments, tests, CI or `.cursor` rules were deliberately kept (`API.md`, `NEEDS_HUMAN.md`, runbooks, `TEST_DATA.md`, `GROWTH.md`, `PROVIDERS.md`, ADR folders). Changing those means editing code references and is a separate, riskier change.
