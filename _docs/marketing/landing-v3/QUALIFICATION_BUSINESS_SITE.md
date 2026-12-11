# Landing V3 qualification: business website (11 December 2026)

Host: https://business.test.kiorly.com, `mshall/kiorly-account` at `21fa4203`. Synthetic data only. The patient website is **not** covered yet.

**Verdict: the automated checks pass. Not yet a production GO: other browsers, real devices, screen readers, native Arabic review, security checks and real lead creation have not been done.**

| Area | Result | Evidence |
|---|---|---|
| Existing browser suite (local build, `21fa4203`) | 54 of 54 pass | `COMPLETE_LANDING_V3_E2E_RESULTS.json` |
| 72 deployed pages at 1280 and 360 px, light and dark (288 runs) | no console errors, failed requests or horizontal scroll | same |
| Lead form, English and Arabic, 360 px | completes; request intercepted, so real lead creation is not verified | same |
| Accessibility (axe, WCAG A and AA) | 288 of 288 runs clean | `ACCESSIBILITY_QUALIFICATION_RESULTS.json` |
| Arabic and right to left | direction, hreflang and brand correct; copy not reviewed by a native speaker | `RTL_AND_LOCALIZATION_RESULTS.json` |
| Browsers | Chrome only; Safari, Firefox, Edge and physical devices not run | `BROWSER_COMPATIBILITY_RESULTS.json` |
| Load time (lab) | largest paint within 2.5 s on every measured page | `PERFORMANCE_QUALIFICATION_RESULTS.json` |
| Layout shift (lab) | passes: worst 0.068 (budget 0.1) | same |

The first measurement, at `fc05319c`, failed on layout shift (home pages 0.40 to 0.54, English registration on desktop 0.16) and found low contrast on one note. Pull request 18 in `kiorly-account` fixed both; the figures above are the re-measurement.

Not measured: INP, field data, screen readers, security checks, visual comparison with the original templates, design maturity scores.
