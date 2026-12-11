# Surgical Care & Medical Tourism 2.0: GO / NO-GO

11 Dec 2026 (final re-run). 20 CONDITIONAL GO, 12 NO-GO, 0 GO.

## What every CONDITIONAL GO below means

- **Permitted scope:** local and kx-test use with synthetic data only.
- **Safeguards:** launch-locked flags stay OFF unless a gate with recorded evidence is set on kx-test; no real patient, provider, money, message or booking data; merge and migration apply stay disabled.
- **Reassessment:** after a deployed run on kx-test of the scenarios behind the row, with a browser, Arabic and RTL pass on any screen involved. Real use additionally needs the dependencies named in the row and the approvals in the dependency list.

No row is an unconditional GO. No capability has release-qualified (L4) evidence.

| Capability | Decision | Disabled or not covered | Remaining dependency | Owner |
|---|---|---|---|---|
| Unified provider identity | CONDITIONAL GO | migration apply, real records | real data migration approval | identity-core |
| Hospital affiliation management | CONDITIONAL GO | hospital-portal decision screen (API only) | hospital agreements | surgical-agency |
| Clinical privileges | CONDITIONAL GO | real privilege grants | clinical governance approval of categories | identity-core |
| Domestic surgical discovery | CONDITIONAL GO | public listing of real providers | verified provider data; browser and Arabic checks | surgical-agency |
| Domestic surgical booking | CONDITIONAL GO | real bookings and payments | clinical safety review | surgical-agency |
| Hospital Partner Portal | CONDITIONAL GO | real partners | partner onboarding and terms; deployed browser pass | surgical-agency |
| Surgeon Portal | NO-GO | all of it: surgeon screens are not built | build the screens | professional-os |
| Agency onboarding | CONDITIONAL GO | real licence acceptance | tourism licensing review | surgical-agency |
| Agency Standalone SaaS | CONDITIONAL GO | private operations are API level | agency terms; data processing agreement | surgical-agency |
| Agency Connected SaaS | CONDITIONAL GO | real coordination; Lab, Pharmacy and Radiology have no client | agency and provider agreements | surgical-agency |
| Agency white-label | CONDITIONAL GO | custom domains and public use of a branded page | branding and domain approval; deployed browser pass | surgical-agency |
| Medical tourism package publication | CONDITIONAL GO | public publication of real packages | legal review of package terms | surgical-agency |
| Domestic agency-managed concierge | NO-GO | real concierge service | agency licence, agreements, support cover | release owner |
| International medical tourism | NO-GO | all international sales and travel | counsel, licensing, cross-border data and payment approvals | founder |
| Agency private supplier management | CONDITIONAL GO | real suppliers | agency data terms | surgical-agency |
| Agency fleet management software | CONDITIONAL GO | live location; real drivers | agency data terms | surgical-agency |
| Revenue Assurance | CONDITIONAL GO | enforcement against a real partner | signed agreements; counsel | revenue-assurance |
| Acquisition attribution | CONDITIONAL GO | use against a real partner | approved attribution window | revenue-assurance |
| Manual financial reconciliation | CONDITIONAL GO | real statements | partner reporting agreement | revenue-assurance |
| Approved fixed service fees | NO-GO | charging any fee | approved fee schedule and signed agreement | founder |
| Percentage-based clinical transaction fees | NO-GO | charging any percentage fee | counsel opinion on medical referral and fee rules | founder |
| Kiorly Pay | NO-GO | surgical fee checkout is built and untested; no real collection | a test of the checkout; payment gate | revenue-assurance |
| Live PSP integration | NO-GO | all live payments | PSP contract, credentials, certification | founder |
| AI Revenue Assurance | NO-GO | any model call; the advisor is a labelled mock | AI gateway wiring and evaluation | revenue-assurance |
| Agency Financial Intelligence | CONDITIONAL GO | real figures | agency data terms; deployed browser pass | revenue-assurance |
| Commercial dispute resolution | CONDITIONAL GO | binding outcomes with partners | dispute terms in agreements | revenue-assurance |
| Synthetic surgical pilot | CONDITIONAL GO | any real person or partner | kx-test flag gates set for the pilot window | release owner |
| Real domestic surgical pilot | NO-GO | all | partners, clinical safety sign-off, privacy review, legal | founder |
| Real medical tourism pilot | NO-GO | all | licensed agency, hospital agreements, legal and cross-border approvals | founder |
| Test deployment | CONDITIONAL GO | behaviour behind flags is not exercised there | run the scenarios on kx-test | release owner |
| Restricted production | NO-GO | all | everything above plus production gate approval | founder |
| General commercial launch | NO-GO | all | restricted pilot evidence first | founder |

## Addendum, 11 Dec 2026: engineering work on NO-GO rows (decisions not re-assessed)

The decisions above are unchanged. They need a re-run on the new mains and, for any screen, a deployed kx-test browser pass in English and Arabic.

| Row | What is true now | Still blocking |
|---|---|---|
| Surgeon Portal | The row is out of date: the screens are on kiorly-marketplace main (`/pro/surgeon`: tasks, cases, schedule, quotations, disputes, earnings, sites and privileges; web test in `professional.test.tsx`). Proposed: CONDITIONAL GO after the re-run. | deployed browser, Arabic and RTL pass |
