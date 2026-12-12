# Pilot qualification and measurement plan (V5, Part 28)

Prepared 12 Dec 2026. This is a plan. No pilot has started, no organization has been recruited, and no customer agreement exists. Every number below is a recruitment target or a hypothesis from Part 248 to 250. None is a result.

## 1. Recruitment targets (not customers)

| Product | Target organizations |
|---|---|
| Clinic | 3 |
| Pharmacy | 3 |
| Laboratory | 3 |
| Radiology | 3 |
| Dental | 3 |
| Nurse | 3 |
| Total | 18 |

Surgical Care and Medical Travel are recruited and qualified separately (hospitals, surgical centers, surgeons, medical tourism companies). A regulated service is never switched on just to fill a target.

## 2. Rules that apply before any real pilot starts

- Founder authorization for each organization, in writing, per product. A pilot with real people is not covered by test-environment approvals.
- Gates D, F and G and each domain activation gate stay closed until their evidence is recorded.
- No real patient data enters a test environment. Real-data pilots use a separately approved environment and consent.
- The live Clinic pilot (Dr Ahmed) is not touched by this plan.

## 3. Hypotheses (Part 250), each needing a baseline first

| Product | Hypothesis | Measure | Baseline needed |
|---|---|---|---|
| Clinic | 30% less selected administrative effort | minutes per task, sampled | time-and-motion on 2 weeks before go-live |
| Pharmacy | 20% less measurable inventory and expiry loss | EGP of expiry write-offs and stock adjustments per month | 3 months of history where it exists |
| Laboratory | 20% lower selected turnaround measures | median and 90th percentile minutes, order to release, per test group | 4 weeks |
| Radiology | 10% relative gain in appropriate equipment utilization | booked and performed minutes over opening minutes, per modality | 4 weeks |
| Dental | 15% relative gain in completion of accepted treatment plans | completed stages over accepted stages per cohort | 3 months |
| Nurse | 15% less avoidable travel time | travel minutes per visit | 4 weeks |
| Surgical Care | 95% reconciliation completion for observable eligible cases | reconciled cases over eligible cases | none (completion rate) |
| Medical Travel | 50% faster package preparation | minutes from inquiry to sent quotation | 4 weeks |
| Onboarding | 50% less selected manual effort | staff hours to first useful transaction | previous manual migrations |
| Commercial | 70% of eligible participants willing to subscribe | signed intent after the pilot | n/a |

These are hypotheses to test, not guaranteed outcomes and not thresholds that override clinical safety. A target missed because it would have required a clinically unsafe shortcut is reported as missed, not hidden.

## 4. Measurement protocol

1. Write down the measure, denominator, business timezone (Africa/Cairo), currency and data-completeness rule before the baseline period starts.
2. Record the baseline window and any seasonal difference (Ramadan, holidays, school terms).
3. Normalize for volume (per 100 visits, per 1,000 dispensed lines) before comparing.
4. Record confounders: staffing changes, new equipment, price changes, other software changes.
5. State sample size and give an interval, not a single number. With fewer than 30 observations in a cell, say so.
6. A savings figure counts as verified only when an independent source supports it (accounting entry, supplier credit note, dispensing ledger). A user's manual entry is recorded as claimed.
7. Do not double count: one improvement belongs to one action.
8. Working capital released is not profit. Staff time saved is not money unless an approved method converts it.

## 5. Commercial evidence

Collect only with consent: interviews, workflow observations, support load, adoption, willingness to pay, retention, trial conversion. No invented testimonials. Synthetic runs are never reported as traction.

## 6. Launch freeze

After qualification the founder reviews a launch scope. New features stop except critical defects; advanced capabilities stay off; external approvals proceed in parallel. The scope is not reopened because a competitor shipped a minor feature.

## 7. Founder actions that block starting

Recruitment conversations and consent forms; legal review of the pilot agreement and data-processing terms; approval of each organization; a decision whether to run the pilot on a separate environment. None of these is done.
