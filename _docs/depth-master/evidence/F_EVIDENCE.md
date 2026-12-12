# Slice F evidence (12 December 2026)

All runs are LOCAL_VERIFIED on synthetic builds on this laptop (Chromium from Playwright, headless). Nothing was run against test.kiorly.com or any deployed host. Raw machine output: `F_audit_*.json` in this folder.

## Commands and observed results

| # | Command (cwd) | Result |
|---|---|---|
| 1 | `npx vitest run` (kiorex-platform/apps/web, after changes and after rebase) | 592 passed, 2 skipped, 0 failed |
| 2 | `npx tsc -b --noEmit` (apps/web) and `npx tsc --noEmit -p tsconfig.json` (apps/api, after `prisma generate`) | no output, exit 0 |
| 3 | `npx eslint src e2e --max-warnings 0` (apps/web) | no output, exit 0 |
| 4 | `NODE_OPTIONS=--experimental-vm-modules npx jest --selectProjects unit --testPathPatterns 'growth/(experiments\|policy)'` (apps/api) | 4 suites, 52 tests passed |
| 5 | `npx vitest run apps/kiorly-site` (kiorly-account) | on my branch before rebase: 81 passed. After rebase on current main: 122 passed, 2 failed. Both failures reproduce on an untouched `origin/main` worktree: "T15 no editorial or internal warning is public" and "the script stays small" (80,928 bytes against an 80,000 limit). Caused by earlier pricing work, not by this slice; not fixed here. |
| 6 | `npx tsc -b` (kiorly-account) | no output, exit 0 |
| 7 | `npx vitest run` (kiorly-account, whole repo, once) | 577 passed, 2 failed in `apps/dev-idp` (passkey flag flow, SCIM groups), 10 skipped; ran while the CPU was busy with the browser audit; not re-run alone; those files are untouched by this slice. |
| 8 | `node scripts/depth-audit-pages.mjs --base http://127.0.0.1:5496 --paths /ar/,/en/,/ar/products/,/en/pricing/ --modes normal,reduced-motion,animations-killed` against the Business site built with `KIORLY_SITE_ENV=local` | 168 runs (4 pages x 3 modes x 2 colour schemes x 7 widths), 0 with problems |
| 9 | same, `--paths /ar/,/en/ --modes script-blocked --widths 320,768,1440` | 12 runs, 3 with problems: English page, dark scheme, scripts blocked: axe colour-contrast (serious) on two ecosystem node buttons. Open (vendored marketing kit). |
| 10 | `node scripts/depth-audit-pages.mjs --base http://localhost:5181 --paths /ar,/en --modes normal,reduced-motion,animations-killed --primary '[data-testid=hero-search-input]' --wait true` against the patient web dev server (`vite`, no API, so the hero only) | 84 runs, 0 with problems |

## What the audit tool checks (and does not)

Checks per run: horizontal overflow, html lang and dir agree, axe-core WCAG 2.0/2.1/2.2 A and AA (serious and critical fail, in normal and script-blocked modes only), controls under 24 px (fail), controls under 44 px (advisory count), focus indicator on the first six Tab stops at 320 and 1440 px, the primary control visible, opaque and in the first screen (home pages), content blocks still hidden when animations are removed or scripts blocked.

Not covered: screen readers, real devices, Safari and Firefox, 200% browser zoom as such, slow-network profiles, keyboard-only journeys through forms, authenticated screens, the live variant B or C (no experiment is running), Egyptian Arabic text expansion. The patient run had no API, so lists, filters and results were never rendered.

## Defects found by the audit, with before and after

| Defect | Before | After |
|---|---|---|
| Business site, English home at 320 px | 3 px (5 px with scripts blocked) horizontal overflow from KPI labels | 0 |
| Business site, scripts blocked, 1024 and 1440 px | primary action 1267 to 1591 px below the top (dashboard 2705 px tall, copy centred) | at the top of the first screen |
| Business site, script loads but crashes | content under `.reveal` stays invisible | released after 4 s (test) |
| Patient web, 320 px | header logo link 22 x 22 px | 44 x 44 |
| Patient web, dark | `text-primary` links 2.6 : 1 (axe serious, two instances on the care card) | #A5B4FC, 8.2 : 1 |
| Patient web, first frame | hero heading, search and links started at opacity 0 | translate only; opaque on the first frame |

Advisories still open (not failures): controls under 44 px, up to 19 of 138 on a Business page and 16 of 62 on the patient home at some widths (mostly inline text links and footer links; WCAG 2.2 AA requires 24 px, which passes). Below-fold content waits for scroll by design.

## Not run (no evidence claimed)

Visual regression (no baseline images exist for these pages; the repository's screenshot specs need the private stack). The existing axe suite `e2e/ui-review/axe.spec.ts` (needs the seeded stack). Lighthouse (needs the built SSR stack). Search and booking API p95. Field LCP, INP, CLS. API integration specs for sitemaps and url-policy (need the private database). Exact commands to run these are in each repository's README and `apps/web/package.json` (`audit:lighthouse`, `e2e`).
