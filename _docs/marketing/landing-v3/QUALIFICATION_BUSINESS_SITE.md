# Landing V3 qualification: business website (11 December 2026)

Host: https://business.test.kiorly.com, `mshall/kiorly-account` at `fc05319c`. Synthetic data only. The patient website is **not** covered yet.

**Verdict: NO-GO for production on layout stability alone; otherwise the automated checks pass.**

| Area | Result | Evidence |
|---|---|---|
| Existing browser suite (local build, `da9c3f1`) | 51 of 51 pass | `COMPLETE_LANDING_V3_E2E_RESULTS.json` |
| 72 deployed pages at 1280 and 360 px, light and dark (288 runs) | no console errors, failed requests or horizontal scroll | same |
| Lead form, English and Arabic, 360 px | completes; request intercepted, so real lead creation is not verified | same |
| Accessibility (axe, WCAG A and AA) | 286 of 288 runs clean; low contrast on one note, English home, dark theme | `ACCESSIBILITY_QUALIFICATION_RESULTS.json` |
| Arabic and right to left | direction, hreflang and brand correct; copy not reviewed by a native speaker | `RTL_AND_LOCALIZATION_RESULTS.json` |
| Browsers | Chrome only; Safari, Firefox, Edge and physical devices not run | `BROWSER_COMPATIBILITY_RESULTS.json` |
| Load time (lab) | largest paint within 2.5 s on every measured page | `PERFORMANCE_QUALIFICATION_RESULTS.json` |
| Layout shift (lab) | **fails**: home pages 0.40 to 0.54, English registration page on desktop 0.16 (budget 0.1) | same |

Open items, sent to the fix owner: the home hero demo panel redraws after first paint and moves the buttons; the English registration heading reflows on desktop; one low-contrast note; at 1280×800 the hero buttons are below the first screen.

Not measured: INP, field data, screen readers, security checks, visual comparison with the original templates, design maturity scores.
