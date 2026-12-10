# Scorecard (master prompt section 15), 10 Dec 2026

**Release state: NOT_READY for all three surfaces. No numeric score is given:** the public redesign and the design-system work were still in progress, signed-in screens were not observed on test, and nobody independent has reviewed anything. A number now would be invented.

| Dimension (weight) | Kiorex public | Kiorly public | Signed-in products |
| --- | --- | --- | --- |
| Brand and art direction (12) | unscored | unscored | unscored |
| Hero and comprehension (12) | open: L001, L004 | open: L007, L009 | n/a |
| Source-derived motion (12) | originals not yet integrated | originals not yet integrated | Health Twin: licence and anatomy questions open |
| Information architecture and conversion (12) | open: L006 | open: L012; no task observation | unscored |
| Product UX and dashboards (14) | n/a | n/a | Dental partly fixed; others unreviewed |
| Responsive, EN/AR, accessibility (12) | axe clean, no sideways scroll 320-2560; open: L003, L005 | axe clean, no overflow; open: L009, L011 | O001 fixed in a pull request; no screen-reader pass |
| Performance and robustness (10) | LCP 3.9 s throttled (open L014) | LCP 1.1 s throttled | unscored |
| Functional integrity and clinical trust (10) | flags unchanged | draft markers in public copy (L010) | existing suites only on changed repos |
| Shared architecture (6) | unscored | unscored | drift check exists in the kit, not yet in product CI |

Hard blockers today: L002 (consent covers actions), L003 (no theme control on a narrow signed-out screen), L010 (internal draft markers visible on the Kiorly test site). Independent review: **pending**.
To score: finish the open rows, capture the "after" set with `capture.mjs` and `acceptance.mjs`, run five task-based sessions each with Arabic and English patients and providers, then have someone who did not build it score the rubric.
