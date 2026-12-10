# Premium experience programme: consolidated report (interim), 10 Dec 2026

## Summary for the founder
- **Release state: NOT_READY.** Public redesign and design-system work are still in progress in two other sessions; this report covers the measurement, rights and operational part.
- **Done:** every line of the master prompt has an owner (151 requirements); the test sites are measured; 603 screens are inventoried; the vendor's licence terms are found and recorded; none of the purchased files is in any public repository; two product defects are fixed (below).
- **Before and after:** Kiorly Home, Arabic first visit: layout shift 0.901 to 0.001 (local production build). Dental command center: tooth chart at least 540 px wide at 390, 1024 and 1440; figures never 3 and 1; repeated messages shown once (18 browser tests passed, synthetic data).
- **Rights: FOUNDER_ATTESTED** (no receipt on file, not vendor-verified). The private package `kiorex-premium-components` exists and holds all templates; **no original template effect is on a test site yet** (`rights/USAGE.md`).

## Decisions only the founder can make
1. **Add the purchase receipt** when convenient (kept privately). Not blocking.
2. **Write to support@uberdesigner.ai** about shared-engine use, collaborator access and AI agents. Not blocking.
3. **Anatomy licence:** which BodyParts3D release is in the Sagitta model (the two licence notes disagree).
4. **Arabic-first or browser language** for a first visit: today an English browser lands on Arabic on both public sites.
5. Name reviewers: native Arabic copy, a dentist for the chart and 3D teeth, and an independent design reviewer.

## Deliverables
| # | Deliverable | Where | State |
| --- | --- | --- | --- |
| 1 | Baseline, route and finding ledger | `BASELINE.md`, `routes.tsv`, `ledger.tsv` | BUILT; live capture covers public and sign-in pages only |
| 2 | Rights manifest and private package design | `rights/` | manifest BUILT; package 0.1.0 published, not yet fetched by a CI deploy |
| 3 | Tokens, components, shell, dashboard registry | design-system session, `status-cards.tsv` | in progress |
| 4 | Two public sites, six product pages | landing session, `status-landing.tsv` | in progress |
| 5 | Specialist screens | `OPERATIONAL_REVIEW.md` | source review; one product changed |
| 6 | Visual evidence | `baseline/` (before) | after captures pending |
| 7 | Test report | below, `baseline/*.json` | partial |
| 8 | Scorecard | `SCORECARD.md` | deliberately unscored |
| 9 | PR map and rollback | below | |
| 10 | Executive summary | this page | interim |

## Test report (this part only)
| What | Result |
| --- | --- |
| Public capture, 60 views (`capture.mjs`) | all HTTP 200; automated axe WCAG 2.x A/AA: no violations |
| Public acceptance (`acceptance.mjs`, 10 Dec, loaded machine) | no sideways scroll 320-2560; no external hosts; heading visible with WebGL blocked and with reduced motion; test sites noindex; heap flat over 20 reloads |
| Throttled mobile lab proxy (4x CPU, slow 4G), median of 3 | Kiorex LCP 3932 ms, CLS 0.014, blocking 213 ms. Kiorly LCP 1132 ms, CLS 0.037, blocking 196 ms. Not field data |
| Without JavaScript | Kiorex shows nothing; Kiorly shows 8 words |
| Dental browser suite | 18 passed, 1 opt-in skipped |
| Dependency licences | permissive only for the four lockfiles checked; Clinic not checked |
| Not done | Safari, Firefox, real phones, screen reader, Lighthouse, signed-in captures, cross-product harness re-run, field metrics |

## Pull requests, changes and rollback
| Repository | PR | Change |
| --- | --- | --- |
| kiorex-workspace | 3, 4, 5 and this one | matrix, baseline, rights, report (documents and read-only scripts) |
| kiorex-account | 3 | `apps/kiorly-home/src/main.tsx`: direction set before first paint |
| kiorly-dental | 2 | `dash.css`, `ui.js`, browser test |

No migrations, flags, package pins or generated copies changed. Rollback: revert the merge commit; the test deploy follows `main`. No production deploy.

## Final checklist (section 16.1)
| Item | Answer |
| --- | --- |
| Every confirmed P0 addressed or blocked; no route omitted | No: L001-L004, L007, L009, L010 open with the landing owner. Inventory is complete from source |
| Brand colour, logos, Tajawal, themes, EN/AR, visible controls preserved | Not changed by this work; L003 and L009 show controls not visible today |
| Both heroes show the product; consent and mobile do not obstruct | No (L002, L009) |
| Licensed originals used wherever permitted | No: package ready, integrations pending (`rights/USAGE.md`) |
| Six verticals and surgery accurate, no fabricated claims | In progress with the landing owner; flags unchanged |
| Health Twin preview or fallback, models distinct | Health-twin sessions; public preview not built |
| Shared foundations extended, coverage verified | Partly; route-by-route verification not done |
| Tests, devices, accessibility, no unauthorised change | Partly (table above); no unauthorised production change |
| Score justified, review status, rollback recorded | Unscored, review pending, rollback above |
