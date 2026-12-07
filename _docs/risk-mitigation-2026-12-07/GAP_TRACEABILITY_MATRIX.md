# Code gap & workstream traceability matrix

Status keys: VERIFIED | IMPLEMENTED-UNVERIFIED | PARTIAL | MISSING | EXTERNAL-BLOCKED | NOT-APPLICABLE

| Control | Risk | Repo / path | Flag | Tests | Status | Gap |
|---|---|---|---|---|---|---|
| Repo/service map | R01 | `_docs/launch-final-2026-12-06/REPO_SERVICE_MAPPING.md` | — | docs | VERIFIED | Keep tips current |
| Engines pin Clinic | R01 | Clinic `vendor/kiorex-engines-0.16.0.tgz` | — | CI | VERIFIED | CM01 satisfied |
| Fitness / boundaries | R01 | `platform/traceability/check.mjs` | — | CI | VERIFIED | — |
| Vertical manifests | R01 | `VERTICAL_CAPABILITY_MANIFESTS.json` | — | docs | BUILT | Enrich with CI check later |
| Standalone Clinic core | R02 | Clinic apps | many OFF | unit/int/e2e | VERIFIED (local) | Live enablement separate |
| Marketplace optional | R02 | ADR-110 + Connect | OFF | fixtures | PARTIAL | Invite send blocked |
| Growth density dashboard | R02 | kiorex-platform growth | OFF | partial | PARTIAL | Small-cohort suppression review |
| CSV import dry-run | R03 | Clinic `onboarding/imports` | — | integration | VERIFIED | Concierge UI MISSING |
| Tenant export | R03 | Clinic exports SC05 | — | tests | VERIFIED | — |
| Trial / subscriptions | R04 | Clinic subscriptions | — | unit/int | PARTIAL | Conversion funnel KPIs PARTIAL |
| Provider success | R04 | platform OB-36 | OFF | fixtures | IMPLEMENTED-UNVERIFIED | Flag ON blocked |
| Acquisition evaluate | R05 | Clinic `marketplace-acquisition.service.ts` | OFF | node test | VERIFIED | — |
| Activation landing | R05 | platform `/activate/:token` | OFF | unit | VERIFIED | — |
| Invite permission + durable row | R05 | Clinic `acquisition-invite.service.ts` + `MarketplaceAcquisitionInvite` | OFF | unit | FIXTURE_TESTED | MessagingHub send hard-blocked (`INVITE_SEND_DISABLED`) |
| MessagingHub single sender | R06 | Clinic comms-hub + ADR-101 | SHADOW | integration | PARTIAL | PRIMARY cutover needs parity |
| Clinical AI OFF | R08 | flags catalogue | OFF | registry | VERIFIED | Keep forever until clinical review |
| Consent / data requests | R07 | Clinic compliance + data_requests | mixed | e2e partial | PARTIAL | Counsel periods EXTERNAL |
| Residency gate | R07/R12 | docs + infra defaults | — | — | EXTERNAL-BLOCKED | Canvas residency undecided |
| Gate F DR | R09 | infra DEPLOY_LOG RTO 37s | — | drill | PARTIAL | Full product Gate F open |
| Attribution PROVIDER_FIRST | R10 | growth / decisions | gated | fixtures | VERIFIED (numbers) | ACTIVE policy ops step open |
| Ops center | R11 | platform OB-15 | OFF | fixtures | IMPLEMENTED-UNVERIFIED | Training EXTERNAL |
| market.zy.live test pack | R12 | platform markets | gated | int | VERIFIED | Real new market needs_choice |
| Country pack deny-default | R12 | platform country-pack test | — | unit | BUILT | SA/UAE/EU EXTERNAL |

## Prioritized implementable P0/P1 (no deploy / no live)

1. Invitation permission API + UI OFF (R05) — **this session**
2. Activation claim security negative tests completeness (R05/R07)
3. Country-pack conformance fixture (R12) — **this session**
4. Vertical capability manifests (R01) — **this session**
5. Trust Charter draft (R10) — **this session**
6. Ops RACI/runbooks (R11) — **this session**
7. Unit economics formula fixtures (R06) — **this session**
8. Other-vertical evaluate-only acquisition adapters OFF (R05)
9. Import concierge status surface (R03)
10. Comms hub parity report automation (R06/CM02) — hold until SHADOW data
11. Gate F evidence collation (R09) — docs
12. AI capability inventory (R08) — docs
13. Compliance workbench checklist (R07) — docs
14. Pilot 18-provider selection template (R02) — docs
15. Non-founder operator synthetic rehearsal script (R11) — later
