# V5.1 front-door checkpoint (session v51-frontdoor), 12 Dec 2026

- **Done (BUILT, FIXTURE_TESTED):** five pure engines in `platform/engines/` (`receptionist`, `zero-touch-registration`, `document-intelligence`, `cx-automation`, `executive-briefing`), 36 tests, evaluation script `qualification/v51/frontdoor-eval.mjs`, evidence in `_docs/v51/frontdoor/` (Part 46 items 17-20, 30, 32, 54).
- **Honest finding:** the first receptionist safety run FAILED (an Arabic prompt injection was not detected; an MSA medication question was not refused). Fixed with a regression test; the post-fix pass is not held-out evidence.
- **Not done:** no HTTP route, screen, persistence or MessagingHub wiring; no channel, speech or OCR vendor; no independent labelling; nothing deployed.
- **For other sessions:** register receptionist tools as domain actions through the V5.1 action registry (runtime session); `OpsFacts` for briefings must come from the product, not from this repo.
- **Gates:** closed. No flags touched. No production touched.
