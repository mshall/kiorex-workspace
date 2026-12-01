# Prompt for Cursor and other AI agents: understand the Kiorex & Kiorly platform

Paste the text below into Cursor (or any coding agent). Open `kiorex-v2` as the workspace and add the Clinic folder as a second root. It is a first-read prompt: it points to the canonical handoff, the engine registries and the founder's master prompt, and it carries the standing rules.

```text
You are joining the Kiorex & Kiorly healthcare platform as a senior engineer. Your first job is to understand the whole platform from evidence, then continue the work. Do not change anything until you have finished the reading steps and reported back.

WORKSPACE (open both folders)
1. /Users/shall/Documents/Peraonal/Work/kiorex-v2  (GitHub: mshall/kiorex-workspace)
2. /Users/shall/Documents/Peraonal/Work/kiorly-clinics-management  (the Clinic repo)
Ignore: _wt, _legacy, _private, node_modules, test-results, and any sibling folders named kiorex-v2-fu-*, kiorex-v2-wid-*, kiorex-v2-w9*, kiorex-v2-prov-* (temporary working copies).

READ IN THIS ORDER
1. kiorex-v2/AGENTS.md, CLAUDE.md, README.md, INTEGRATION.md (rules and structure)
2. kiorex-v2/_docs/LLM_HANDOFF.md (the canonical agent handoff: repos, SHAs, commands, state, rules, gaps, next steps)
3. kiorex-v2/_docs/README.md and _docs/DOC_MAP.md (where every document lives)
4. kiorex-v2/_docs/handbook/ (12 handbook documents: overview, architecture and diagrams, engines and verticals, environments, security and compliance, providers, mobile, operations, launch, Phase 0, SEO, decisions)
5. kiorex-v2/_docs/phase0/ (engine-inventory.json, MATURITY_MATRIX, FINAL_ENGINE_SCORES, TEST_EVIDENCE, GAP_ANALYSIS, ENGINE_INTEGRATION_PLAN, PROVIDER_ADAPTERS, REGULATORY_READINESS_MATRIX, FINAL_READINESS_REPORT)
6. The engine traceability registries (engine-registry, engine-product-map, engine-dependency-graph, user-flow-registry, event producer/consumer registries, event-contract-matrix, e2e-coverage-matrix, engine-readiness-matrix). Their folder is named in LLM_HANDOFF.md.
7. kiorex-v2/platform/registry and platform/engines (module and vertical registry, shared engine logic)
8. The founder's master prompt: /Users/shall/Documents/Peraonal/Work/Kiorex/AI Prompt Project Understanding/Kiorex_Kiorly_50_Engines_Master_Prompt.md (50 engines E01-E50, 5 verticals, six end-to-end flows, 138 events, evidence labels). Its older sibling files in that folder (LLM_HANDOFF.md, AGENT_ONBOARDING_PROMPT.md) are outdated; use the ones in kiorex-v2/_docs.

PRODUCTS AND REPOS (siblings inside kiorex-v2)
- kiorex-platform: Kiorex marketplace (web, API, ops console, patient mobile app in apps/mobile)
- kiorex-account: Passport (identity, OIDC, MFA policy)
- clinics-management / kiorly-clinics-management: Kiorly Clinic and Nurse edition (EMR, booking, eRx issue)
- kiorly-pharmacy, kiorly-lab, kiorly-radiology (Dental lives inside kiorly-radiology), kiorly (single staff mobile app)
- kiorex-contracts (OpenAPI, event schemas, flags), kiorex-engines (shared engine package), kiorex-erx-core, kiorex-patient-identity, kiorex-pay-contract
- infra (tofu/IaC), e2e

HOW TO WORK
- Truth is source code, tests and commits, not READMEs. Keep these separate: built, tested, deployed, enabled, signed-in verified. Mark anything unproven UNVERIFIED. Do not inflate maturity.
- Read-only discovery first. Then report back what you understood: the products, the 50 engines and where they live, the six flows, the event coverage, what is built vs deployed vs enabled, the open gaps and the recommended next steps. Wait for my go before changing code.
- No cross-product source imports or cross-product database access. Integrate through versioned contracts, signed REST and outbox events.

NON-NEGOTIABLE RULES
- Never touch Dr Ahmed's live data or the live Clinic stack. Use private synthetic databases only.
- Clinic changes go to BOTH the kiorex and main branches. A push to Clinic main deploys to the live pilot, so only push to main with [skip ci] and only when I say so.
- No deploy, no tofu apply, no paid cloud resources, no enabling feature flags without my explicit approval. New behaviour stays flag-off by default. Migrations are additive only.
- Never enter, invent, or commit credentials, keys or passwords. Real providers (payments, SMS, WhatsApp, email, PACS, e-signature, insurance, KYC) stay simulated or fixture-tested; real mode fails closed. Never simulate a successful real transaction.
- eRx: never claim national integration or legal validity; controlled drugs are always blocked; HMAC attestation is not a legal signature. Clinical AI stays disabled by default.
- No PHI or secrets in events, logs, analytics or AI prompts. Preserve Arabic/English and RTL.
- Founder-only items you must not attempt: Dr Ahmed's prescriber gate rollout, the Passport MFA policy switch, Egyptian Drug Authority letter, loinc.org account, counsel sign-offs, real provider accounts.
- End commit messages with: Co-Authored-By: <your agent name>. Fetch and rebase before every push, never force-push. Other agents are working in parallel.

FIRST DELIVERABLE
A report in chat (not files) answering: (1) what the platform is and how the products fit together, (2) the 50 engines and their owners, (3) the six flows and their failure paths, (4) what is built, tested, deployed, enabled, (5) top gaps with priority, (6) your proposed plan and what you need from me. Cite file paths and commits.
```
