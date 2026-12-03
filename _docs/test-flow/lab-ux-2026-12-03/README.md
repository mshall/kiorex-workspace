# Lab web UX pass (3 Dec 2026): evidence

Before and after screenshots from the journey audit, `kiorly-lab/apps/web/e2e/lx-ux-audit.spec.ts`. The audit ran on a private stack with synthetic data, in EN and AR, light and dark, at 360 and 1280 px. This folder keeps 8 representative pairs; the full set of 152 per run is regenerated in `apps/web/test-results/ux-audit/`.

| | Before (kiorly-lab `c41624f`, report mode) | After (kiorly-lab `13823ed`, strict mode) |
|---|---|---|
| axe WCAG 2.0/2.1/2.2 A and AA, serious and critical | 0 | 0 |
| Horizontal overflow | Finance at 360 px | none |
| Targets under 24 px (WCAG 2.2 2.5.8) | 13 px checkboxes on worklist, validation and inventory; 20 px links on critical values | none |
| One h1 per page | `/verify` had none | all pages |
| Untranslated keys on screen | not checked | none (new check) |
| Entry bundle, gzip | 304 KiB (both languages inside) | 198 KiB (one language chunk, 50 KiB EN or 57 KiB AR, loads before the first render) |

**Journey changes**
- **Validation:** analyzer results carry an "Analyzer · preliminary" label and show their source. A banner counts the analyzer results held for a person and links to *Devices > Unmatched results*.
- **Purchasing:** cancelling an order asks for confirmation.
- **Finance:** shows empty states instead of blank charts.
- **Critical values:** the links have larger targets on mobile.

**Budget:** `npm run perf:budget -w web` holds the entry at or under 215 KiB, each language at or under 65 KiB, and each journey page at or under 12 KiB. Lighthouse is not installed in the repository; the budget measures the bytes it would weigh.

**Still to do:**
- runtime Web Vitals (LCP, CLS) on a production build with Lighthouse or WebPageTest;
- moderate-impact axe findings (only serious and critical are gated);
- a screen-reader walkthrough with NVDA and VoiceOver.
