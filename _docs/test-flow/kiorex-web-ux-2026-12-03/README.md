# Kiorex patient web: UX pass (3 Dec 2026)

Scope: the Kiorex patient web (`kiorex-platform/apps/web`) and the Passport hosted pages (`kiorex-account/apps/passport-ui`). The ops console and its SEO settings belong to other sessions and were not touched. Commits: kiorex-platform `32b5d026`, kiorex-account `529738f`. Nothing deployed.

## How it was measured

Private stack only (`apps/web/e2e/ui-review/private-stack.mjs`): the Kiorex API built from the checkout on a private Postgres, the API's fake Clinic, a local token issuer whose JWKS the API trusts, the web on its own port. Never the shared database or the shared dev ports.

- `audit.spec.ts`: 30 routes (23 signed-in, 6 signed-out, and the first doctor profile), EN and AR, desktop 1280 and phone 390. Each gets a full-page screenshot, axe (WCAG 2.0, 2.1 and 2.2 A/AA), layout shift, horizontal overflow and console errors.
- `journeys.spec.ts`: the booking journey (search, profile, pick a time, checkout), with axe on the profile and checkout steps.
- Lighthouse: the repo script on the public SSR pages, and the CLI on the production build of the app (`vite build` plus `vite preview`).
- Passport: its own suite on a private database (`TEST_DATABASE_URL`).

## Results

| Check | Before | After |
|---|---|---|
| axe, 120 page views (EN/AR × desktop/phone) | 0 violations | 0 violations (the gate fails on any serious or critical) |
| Booking journey (4 runs) | completes, 0 serious | completes, 0 serious |
| Layout shift in the app (Playwright) | 0 | 0 |
| Horizontal overflow | none | none |
| Lighthouse phone `/welcome` | CLS 0.483, perf 79 | CLS 0.002, perf 84 |
| Lighthouse phone `/signin` | CLS 0.442, perf 64 | CLS 0.002, perf 84 |
| Lighthouse public SSR specialty hub (phone / desktop) | perf 100, a11y 100, LCP 0.66 s / 0.17 s, CLS ≤ 0.011 | unchanged |
| Public JS budget | 101.4 KB gzip of 120 | unchanged |
| Passport hosted pages (25 tests) | — | axe clean at six widths (EN/AR, light/dark), keyboard path, reduced motion: 25/25 |

SEO scores of 66 are expected: off-production builds serve `noindex` by design.

The `/welcome` phone LCP rose from 1.05 s to 4.57 s. That is a truer number, not a regression. Before the fix, the largest element was the footer, painted early and then pushed down by the content (the 0.48 shift). With the footer kept below the fold, Lighthouse times the real content, which arrives at about 4.6 s, the same as `/signin` before and after.

## What changed (UI only)

- **Search filters:** care type and "at home" sit in one row, with a divider and a location icon on "at home". On a phone, both chip rows are single horizontal scrollers with an edge fade and snap points, so there's no hint gap and no four rows of chips before the results.
- **Search button:** icon-only on a phone, so the field keeps its width and the placeholder is no longer cut. The label stays the accessible name.
- **Booking stepper:** a phone shows only the current step's label (the others stay for screen readers) instead of a truncated "Choose a…".
- **Text-only segmented choices** (for example the wallet's Reports / Trends / Family / Sharing): a compact 2×2 grid on a phone, one row on wider screens, 44 px targets, instead of four full-width cards (about 250 px).
- **Footer:** the theme toggle is no longer repeated for a signed-in user.
- **Layout:** `main` is at least one screen tall, so the footer no longer appears and then jumps while a route loads.

Screenshots: `before/` and `after/`. Summaries: `audit-summary.json`, `lighthouse-summary.json`.

## Open (not done here)

Update 3 Dec 2026: the LCP and imaging/dental/nurse items below are closed in `../kiorex-web-lcp-verticals-2026-12-03/README.md`.

- **Phone LCP of the app pages is about 4.6 s** under simulated throttling (budget 2.5 s). About 267 KB gzip of JS sits on the critical path (`index` 149 KB plus a shared `states` chunk 118 KB). Splitting that chunk, or prerendering the public app pages (`/welcome`, `/signin`), is the next step.
- **Imaging, dental and nurse booking** have no screens on the patient web; those journeys exist only in the mobile app.
- **Consent banner:** while unanswered it covers mid-page content on a phone. It still carries "Draft wording: not yet approved" (legal copy, founder or counsel).
