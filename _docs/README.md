# Kiorex and Kiorly documentation

Status as of 1 Dec 2026. **Start with the handbook**: twelve numbered documents, each with diagrams. Five current PDFs are built from it. Everything else is a deeper reference that the handbook points to. Removed or merged files are listed in [DOC_MAP.md](DOC_MAP.md); git history keeps them.

## Handbook (read these first)

| # | Document | Covers |
|---|---|---|
| 01 | [Overview and product map](handbook/01_Overview_and_Product_Map.md) | Products, status vocabulary, hard rules |
| 02 | [Architecture and diagrams](handbook/02_Architecture_and_Diagrams.md) | Layers, data model, state machines, diagram atlas, standards |
| 03 | [Engines and verticals](handbook/03_Engines_and_Verticals.md) | Lab, Radiology, Dental, eRx, identity, Pay |
| 04 | [Environments and deployment](handbook/04_Environments_and_Deployment.md) | kx-test, pilot, prod; AWS and Huawei |
| 05 | [Security, compliance and regulatory](handbook/05_Security_Compliance_and_Regulatory.md) | Controls, Gate G matrix |
| 06 | [Provider configs and integrations](handbook/06_Provider_Configs_and_Integrations.md) | Mock to real, channels |
| 07 | [Mobile apps](handbook/07_Mobile_Apps.md) | Staff and patient apps |
| 08 | [Operations, runbooks and cost](handbook/08_Operations_Runbooks_and_Cost.md) | Runbook index, cost |
| 09 | [Launch preparation and founder actions](handbook/09_Launch_Preparation_and_Founder_Actions.md) | Go-live order, who closes what |
| 10 | [Phase 0 readiness and verdict](handbook/10_Phase0_Readiness_and_Verdict.md) | NO-GO baseline, gates, evidence |
| 11 | [SEO and growth](handbook/11_SEO_and_Growth.md) | Indexing rules, measurements |
| 12 | [Decisions index](handbook/12_Decisions_Index.md) | ADR table (generated) |

## PDFs

Current PDFs live in [`pdf/published/`](pdf/published): Executive Overview, Architecture and Engines, Operations and Launch, Security and Compliance, Phase 0 Readiness. Regenerate with `cd _docs/pdf && npm install && node handbook.mjs` (see [pdf/README.md](pdf/README.md)). KX volumes (KX-00 to KX-41): `node build.mjs --all --out <dir>`. Four presentations: [decks/](decks). Check diagrams with `node check-mermaid.mjs _docs`.

## Living documents

| Document | Use |
|---|---|
| [LLM_HANDOFF.md](LLM_HANDOFF.md) | Handoff for any engineer or agent: rules, repos, state log |
| [LAUNCH_PREPARATION_GUIDE.md](LAUNCH_PREPARATION_GUIDE.md) | Authoritative row-by-row list of what is open before launch |

## Deep references

| Folder | Holds |
|---|---|
| [rev23/](rev23) | Product requirement volumes KX-00 to KX-34, PAY-01 and PAY-02 (Rev 2.8) |
| [adr/](adr) | Architecture decision records ADR-059 onward (earlier ones are in `rev23/KX-01`); numbers via `scripts/adr-new.sh` |
| [phase0/](phase0) | Phase 0 reports, scores, matrices, inventory (owned by the Phase 0 programme) |
| [lab/](lab), [radiology/](radiology), [dental/](dental), [erx/](erx), [identity/](identity) | One engine document, one status document, and runbooks or manuals each |
| [environments/](environments) | Environments, DNS, URL registry, cost right-sizing |
| [mobile/](mobile) | Mobile design, tier matrix, status and testing |
| [integrations/](integrations) | Provider go-live and the Passport entry contract (platform runbooks live in `kiorex-platform/Docs`) |
| [growth/](growth), [research/](research) | Growth engine decisions, SEO playbook, research briefs |
| [security/](security) | Pentest report, performance, incident record |
| [design/](design) | Design system, UI/UX review findings |
| [telehealth/](telehealth) | Telehealth plan |
| [test-flow/](test-flow) | Test evidence screenshots (not documents) |
| [guides/](guides) | Generators for the screenshot-based manuals (outputs were removed; regenerate with the capture scripts) |
| [registry/](registry) | Service URL registry and emit scripts |
| [pdf/](pdf) | PDF builder, handbook composer, published PDFs |
