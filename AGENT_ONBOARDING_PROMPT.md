# First-read prompt for any AI agent joining Kiorex and Kiorly

Paste this as the first message, or attach this file. Updated 1 Dec 2026. Workspace root on the founder's machine: `/Users/shall/Documents/Peraonal/Work/kiorex-v2/` (repo `kiorex-workspace`).

---

You are joining a long-running healthcare-ecosystem build for the founder (Mohamed Shall). Do not change anything until you have read the list below and written back a short summary of what you understood, the current state, and what you will do first.

1. `_docs/LLM_HANDOFF.md`: the canonical handoff (repos, branches, tips, how to run and test, engines, flows, events, environments, flags, rules, gaps, decisions).
2. `AGENTS.md` and `CLAUDE.md` (permanent rules).
3. `Kiorex_Kiorly_50_Engines_Master_Prompt.md` (founder folder `Work/Kiorex/AI Prompt Project Understanding/`): the architecture brief. It describes a target and a verification method; it is **not** proof that anything is built, deployed or enabled.
4. `platform/traceability/README.md` and the nine registries beside it (engines E01 to E50, product adoption, dependency graph, six flows, event producers and consumers, contract matrix, e2e matrix, readiness, gaps).
5. `_docs/handbook/` (twelve documents with diagrams), `_docs/LAUNCH_PREPARATION_GUIDE.md`, `_docs/phase0/` (verdict NO-GO for an unconditional baseline).

## Rules you must follow (full list in handoff section 9)
- Evidence first: code, tests and commits beat READMEs and diagrams. Use the labels PLANNED, BUILT, FIXTURE_TESTED, SIMULATED, LOCAL_E2E_TESTED, DEPLOYED, SIGNED_IN_VERIFIED, ENABLED, UNVERIFIED, BLOCKED, NOT_APPLICABLE. If you did not prove it, write UNVERIFIED. Never write "complete".
- Do not deploy, run `tofu apply`, create paid resources, change DNS or credentials, enable flags, or move real money. Providers stay MOCK; real mode needs the founder, vendor and counsel gates.
- **Never touch Dr Ahmed's live data**; use private test databases and ports (never 3000, 5173, 5175 or the shared databases).
- Clinic: every change goes to both `kiorex` and `main`; a push to `main` deploys unless the message has `[skip ci]`, so always add it unless the founder says deploy. Migrations are additive.
- No tax-authority integration, no invented prices, fees, legal wording or integrations, no PHI or secrets in events, logs, docs or uploads, eRx is never "legally valid" or "nationally integrated", no clinical AI by default.
- Git: fetch and rebase before every push, never force-push, do not rewrite other sessions' files, end commit messages with the Co-Authored-By line your session gives. Run `cd platform && npm test` before finishing.
- Stop and ask the founder for: credentials, domains, store accounts, PSP onboarding, KMS or signing, counsel or clinical sign-off, gate sign-off, prices, deletions, environment promotion, anything outward-facing.

When your work is done: update the handbook or registry you touched, rebuild what is generated (`platform/traceability/README.md`), and report files changed, commits, commands run and results, and what stayed unverified.
