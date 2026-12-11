# Universal Healthcare Identity Framework 1.0: GO / NO-GO

11 Dec 2026 (final re-run). 21 CONDITIONAL GO, 6 NO-GO, 0 GO.

## What every CONDITIONAL GO below means

- **Permitted scope:** local and kx-test use with synthetic data only.
- **Safeguards:** launch-locked flags stay OFF unless a gate with recorded evidence is set on kx-test; no real patient, provider, money, message or booking data; merge and migration apply stay disabled.
- **Reassessment:** after a deployed run on kx-test of the scenarios behind the row, with a browser, Arabic and RTL pass on any screen involved. Real use additionally needs the dependencies named in the row and the approvals in the dependency list.

No row is an unconditional GO. No capability has release-qualified (L4) evidence.

| Capability | Decision | Disabled or not covered | Remaining dependency | Owner |
|---|---|---|---|---|
| Canonical patient identity | CONDITIONAL GO | automatic linking from demographics | typo matching defect closed and re-measured | patient identity |
| Canonical practitioner identity | CONDITIONAL GO | migration apply | migration approval; real data quality review | identity-core |
| Canonical organization identity | CONDITIONAL GO | migration apply | migration approval | identity-core |
| Canonical facility identity | CONDITIONAL GO | transfers between operators beyond correction | migration approval | identity-core |
| Canonical branch identity | CONDITIONAL GO | branch switching not checked in a deployed browser | migration approval | identity-core |
| Canonical workforce identity | CONDITIONAL GO | product adoption | product mappings | identity-core |
| Medical tourism organization identity | CONDITIONAL GO | cross-vertical use | licensing review | identity-core |
| Account linking | CONDITIONAL GO | real claims | deployed claim and dispute run | identity-access |
| Single Sign-On | CONDITIONAL GO | new relying products | deployed sign-in regression | identity-access |
| Multiple organization memberships | CONDITIONAL GO | enforcement inside products | product adoption | identity-access |
| Workspace switching | CONDITIONAL GO | a deployed branch switch | browser pass on kx-test with the flag on | identity-access |
| Professional credential reuse | CONDITIONAL GO | reuse across products | verification procedure and source | identity-access |
| Clinical privilege enforcement | CONDITIONAL GO | enforcement outside surgical care | clinical governance approval | identity-core |
| Universal Practitioner Calendar | CONDITIONAL GO | real external calendars (mock only) | a real connector; product adapters on in test | professional-os |
| Cross-product booking conflict prevention | NO-GO | any promise of real-time cross-product availability | every booking channel connected and unknown sources handled | professional-os |
| Professional financial aggregation | NO-GO | showing earnings as complete | source domains must report earnings | professional-os |
| Organization financial aggregation | NO-GO | consolidated or group figures | group consolidation and reconciliation | professional-os |
| Agency cross-product integration | CONDITIONAL GO | live coordination between deployed products | clients for Lab, Pharmacy, Radiology; deployed run | surgical-agency |
| Unified Marketplace profiles | CONDITIONAL GO | public publication | profile consent and moderation | professional-os |
| Reputation | CONDITIONAL GO | public publication of real reviews; agency replies | moderation policy | professional-os |
| Identity migration | CONDITIONAL GO | apply (dry run only) | approval, backup, rehearsal on a copy | identity-core |
| Identity Governance Center | CONDITIONAL GO | merge on real records | named stewards and procedure | identity-core |
| Standalone operation | CONDITIONAL GO | none beyond the common safeguards | deployed product regression with identity unconfigured | product-adoption |
| Connected operation | NO-GO | live registry resolution: never run | product keys on kx-test and a deployed run | product-adoption |
| Test deployment | CONDITIONAL GO | behaviour behind flags is not exercised there | run the scenarios on kx-test | release owner |
| Restricted production | NO-GO | all | production gate approval and the rows above | founder |
| General commercial activation | NO-GO | all | restricted production evidence | founder |

## Addendum, 11 Dec 2026: engineering work on NO-GO rows (decisions not re-assessed)

The decisions above are unchanged. They need a re-run on the new mains and, for any screen, a deployed kx-test browser pass in English and Arabic.

| Row | What changed | Still blocking |
|---|---|---|
| Professional financial aggregation | Clinic reports approved and paid doctor statements as earnings, off unless `KIOREX_PRO_EARNINGS_ORGS` lists the organisation (kiorly-clinic PRs 123 and 124, not merged). | merge and configuration; no other product records practitioner pay (Dental, Nurse, Radiology, Lab, Pharmacy); no telemedicine, surgeon-fee or agency-payment records. Figures are not complete. |
| Organization financial aggregation | Group view includes branches and money filed under mapped product organisation ids, breaks down by member and names the reporting sources (kiorly-marketplace PR 66). | currency conversion and intercompany elimination need a finance owner's rule; completeness depends on the row above |
| Cross-product booking conflict prevention | Clinic recurring series, waitlist autofill, public reschedule and home-visit assignment, and Dental online booking confirm, now ask the shared calendar first (kiorly-clinic PRs 123/124, kiorly-dental PR 13). | external calendars are a mock; imports are only reported afterwards; Nurse private-duty shifts and any booking made outside these products are not connected; an unreachable platform does not block a booking (by design) |
