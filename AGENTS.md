# Agents: start here

This workspace is the Kiorex and Kiorly ecosystem. Before doing anything, read in this order:

1. `_docs/LLM_HANDOFF.md` : full handoff (what exists, hard rules, repos and branches, state, open decisions, deployment facts, how to continue).
2. `CLAUDE.md` : permanent rules and condensed brief.
3. `_docs/LAUNCH_PREPARATION_GUIDE.md` : what is still open before launch.

Non-negotiables: no deploys or AWS access, `[skip ci]` on any push to Clinic `main`, never touch ports 3000/5173/5175 or the founder's checkout `kiorly-clinics-management`, mock providers by default, never invent prices or legal wording, no tax-authority integration, private DBs and ports for tests.
- **Architecture (three layers, founder brief 30 Nov 2026; ADR-074, ADR-096):** Layer 1 is one domain engine per vertical (Clinic, Pharmacy, Lab, Radiology, Dental). Layer 2 is the Kiorly Vertical Framework, which is libraries and contracts, not a service. Layer 3 is the shared engines, with one owner each (`_docs/handbook/02_Architecture_and_Diagrams.md`). Read `_docs/handbook/02_Architecture_and_Diagrams.md` (rules R1 to R14) and `_docs/handbook/02_Architecture_and_Diagrams.md` before adding a vertical or a shared capability. Never add a second payment, patient, booking, notification or marketplace implementation. Before finishing any change, run `cd platform && npm test` (registry, four-mode conformance and workspace fitness, about 2 s). A rule you need to break needs an ADR, never a silent exception.
- Documentation: start at `_docs/README.md` (twelve-document handbook with diagrams, current PDFs in `_docs/pdf/published/`); removed or merged files are mapped in `_docs/DOC_MAP.md`.
- Environments, domains and URLs (27 Nov 2026, ADR-059 Proposed): canonical host list `_docs/registry/service-url-registry.yaml` (run `node _docs/registry/validate-registry.mjs`); docs in `_docs/environments/`. Never type a host into code; do not touch DNS, certificates or AWS without the founder.
- Infrastructure as code (OpenTofu, aws|huawei switch, kx-test/pilot/prod): `infra/tofu/README.md`; setup guide for the founder's own steps: `_docs/guides/KIOREX_LAUNCH_SETUP_GUIDE.html`.
- ADR numbers (founder rule, 30 Nov 2026): never choose one by hand. Run `scripts/adr-new.sh "short-title"` (allocates the next free number under a lock, looking at the tree and origin/main) and `scripts/adr-new.sh --check` before committing docs. Duplicates found on 30 Nov: 066 (eRx signing vs Lab revoke) and 069 (edge gateway vs Lab critical fallback); owners renumber the newer file.
