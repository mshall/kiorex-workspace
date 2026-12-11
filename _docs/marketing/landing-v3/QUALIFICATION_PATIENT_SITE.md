# Landing V3 qualification: patient website (11 December 2026, re-measured)

Host: https://test.kiorly.com, `mshall/kiorly-marketplace` at `d74e3882`. Signed out. Full figures: `PATIENT_SITE_QUALIFICATION_RESULTS.json`.

**Verdict: NO-GO for production. The four earlier defects are fixed on all but one point: the health passport page still shifts more than the budget on phones. Signed-in paths, other browsers and real devices are not qualified.**

| Area | Result |
|---|---|
| 48 public pages at 1280 and 360 px, light and dark (192 runs) | all load; no console errors, sideways scroll or old name; Arabic direction correct; noindex |
| 64 internal links | all resolve |
| Demo controls | respond without errors |
| Accessibility (axe, WCAG A and AA) | 192 of 192 runs clean (theme button size fixed) |
| Keyboard | home search field and area list now show focus |
| Mobile load time (Lighthouse, median of 3) | passes: largest paint 0.91 to 0.92 s (was 3.3 to 4.2 s; budget 2.5 s) |
| Layout shift, home | passes: 0 on desktop and phone (was 0.31 on desktop) |
| Layout shift, health passport on a phone | **fails**: 0.107 to 0.134 across two runs (budget 0.1) |
| Web unit tests | 559 pass, 2 skipped |

Not run: sign-in with a one-time code and the signed-in pages (need the founder's approval); the web owner's throttled-phone timing; Safari, Firefox, Edge and real devices; screen readers; native Arabic review; security checks; field performance.
