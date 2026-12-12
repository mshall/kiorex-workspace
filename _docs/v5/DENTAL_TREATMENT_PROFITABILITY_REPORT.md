# Dental treatment profitability report (V5 Part 8)

Dated 12 Dec 2026. Status: core BUILT and FIXTURE_TESTED; **no figures are reported because nothing is wired to real data**.

- `dental-domain/src/economics.ts` (merged, PR 20): contribution per completed procedure = newest ACCEPTED quotation line minus materials, lab, chair time and compensation. Any unknown cost gives no contribution and names what is missing. Groups by procedure code, practitioner or chair count incomplete procedures instead of adding them as zero. 6 tests.
- `presentation.ts`, `chair-utilisation.ts` (PRs 20, 21): presentation from clinician-approved text, chair utilisation and gaps.
- Not done: API route and Financial Command Center wiring, configured chair cost per minute, a compensation rule source. Until then there is no practice-level profitability number and none should be quoted.
