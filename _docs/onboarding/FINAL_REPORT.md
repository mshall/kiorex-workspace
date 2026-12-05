# Provider onboarding — final programme report (OB-37)

Status: **NOT PRODUCTION-COMPLETE** — 5 Dec 2026 (analysis refresh).

## Executive answer

| Question | Answer |
|---|---|
| Is automated provider onboarding **fully** complete? | **No.** Waves 1–3 are **FIXTURE_TESTED** with **flags OFF**. Wave 4 proof (OB-33 joint Modes A–D Playwright, OB-34 load) is incomplete. Counsel/vendors/Meta/flag gates remain. |
| Can it onboard a real Egyptian provider end-to-end in production today? | **No.** Gov APIs are mocks (OB-38), OCR/e-sign fixtures (OB-39), N-5 content awaits counsel, production flags OFF by design. |
| Is the engineering composition done? | **Mostly yes** for gated modules: E09 0.14.0, platform OB-10/11/14/15/18/19/21/35/36, product OB-22–32 — FIXTURE_TESTED, OFF. |

## Scorecard

| Area | Status | Evidence |
|---|---|---|
| E09 engine 0.14.0 | FIXTURE_TESTED | engines tests |
| Clinic OB-22–25 | FIXTURE_TESTED, OFF | Clinic main/kiorex |
| Pharmacy OB-26 | FIXTURE_TESTED, OFF | Pharmacy main |
| Lab OB-27/28 | FIXTURE_TESTED, OFF | Lab main |
| Radiology OB-29/32 | FIXTURE_TESTED, OFF | Radiology main |
| Dental OB-30 | FIXTURE_TESTED, OFF | Dental main |
| Staff OB-31 | FIXTURE_TESTED, OFF | kiorly main |
| Platform wave 2 | FIXTURE_TESTED, OFF | tip through security commits |
| OB-20 branch protection | CLOSED | kiorex-platform main |
| OB-33 exception catalogue | CATALOGUED | `EXCEPTION_SCENARIOS.md` (32) |
| OB-33 joint Playwright | OPEN | Modes A–D × verticals not started |
| OB-34 load | OPEN | Not started |
| N-5 / OB-38/39 / Meta | AWAITING_GATE | External |
| Any flag ENABLED in prod | No | Standing rule |

## Maturity (programme)

| Lens | Level |
|---|---|
| Engineering delivery of gated modules | **High** (built + fixture) |
| Cross-product proof | **Low** (OB-33/34 open) |
| Production readiness | **Low** until counsel, vendors, Meta, sandboxes, flag-by-flag gates |

Do **not** treat this as Gate D / F / G closure.

## Next (ordered)

1. Founder: prioritise OB-33/34 vs flag turn-ons (`FOUNDER_DECISIONS_OPEN_2026-12-05.md`)
2. Eng: joint Playwright private-stack from EXCEPTION catalogue + xp harness
3. Eng: `onboarding-load.k6.js` (OB-34)
4. Enable flags only with explicit gate records
