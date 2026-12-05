# Provider onboarding — final programme report (OB-37)

Status: **DRAFT / PARTIAL** — 5 Dec 2026. Wave 3 product work and platform wave 2 leftovers are FIXTURE_TESTED with flags OFF. Joint Modes A–D Playwright (OB-33) and load (OB-34) are still open.

## Scorecard (evidence labels only)

| Area | Status | Evidence |
|---|---|---|
| E09 engine composition 0.14.0 | FIXTURE_TESTED | `platform` / engines tests |
| Clinic OB-22–25 | FIXTURE_TESTED, OFF | Clinic main |
| Pharmacy OB-26 | FIXTURE_TESTED, OFF | Pharmacy main |
| Lab OB-27/28 | FIXTURE_TESTED, OFF | Lab main |
| Radiology OB-29/32 | FIXTURE_TESTED, OFF | Radiology main |
| Dental OB-30 | FIXTURE_TESTED, OFF | Dental main |
| Staff OB-31 | FIXTURE_TESTED, OFF | kiorly main |
| Platform OB-10/11/14/15/18/19/21/35/36 | FIXTURE_TESTED, OFF | tip through `38324ec7`+ |
| OB-33 Modes A–D e2e | OPEN | Not started |
| OB-34 load | OPEN | Not started |
| N-5 counsel mapping | CODE CLOSED / AWAITING_GATE | Counsel sign-off |
| OB-38/39 vendors | AWAITING_GATE | External |
| Any flag ENABLED in prod | No | Standing rule |

## Maturity (programme, not money)
- Engineering delivery of gated modules: **high** (built + fixture).
- Production readiness: **low** until counsel, vendors, Meta, branch protection, and flag-by-flag gates.
- Do **not** treat this draft as Gate D / F / G closure.

## Next
1. Founder checklist: `_docs/onboarding/FOUNDER_DECISIONS_OPEN_2026-12-05.md`
2. Optional: OB-33 private-stack Playwright, then OB-34 k6
3. Enable flags only with explicit gate records
