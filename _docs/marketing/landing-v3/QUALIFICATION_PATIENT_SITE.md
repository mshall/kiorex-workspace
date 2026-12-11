# Landing V3 qualification: patient website (11 December 2026)

Host: the patient test site, `mshall/kiorly-marketplace` at `ad82d66f`. Signed out. Full figures: `PATIENT_SITE_QUALIFICATION_RESULTS.json`.

**Verdict: NO-GO for production. Content and behaviour checks pass; layout shift, mobile load time and two accessibility points fail.**

| Area | Result |
|---|---|
| 48 public pages at 1280 and 360 px, light and dark (192 runs) | all load; no console errors, sideways scroll or old name; Arabic direction correct; noindex |
| 64 internal links | all resolve |
| Demo controls (journeys, body-area explorer, assistant) | respond without errors |
| Web unit tests | 555 pass, 2 skipped |
| Accessibility (axe, WCAG A and AA) | 96 of 192 runs clean: **every phone run fails** on one control, the theme button |
| Keyboard | **home search field and area list show no focus indicator** |
| Layout shift | **fails**: home on desktop 0.31 (budget 0.1) |
| Mobile load time (Lighthouse) | **fails**: largest paint 3.3 to 4.2 s (budget 2.5 s) |

Not run: signed-in pharmacy, dental and telemedicine on the test host (needs the founder's approval to sign in); Safari, Firefox, Edge and real devices; screen readers; native Arabic review; security checks; field performance.

Defects were sent to the web owner.
