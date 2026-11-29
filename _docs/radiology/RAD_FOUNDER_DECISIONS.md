# Radiology programme: founder decisions needed

Date 30 Nov 2026. Each item says what blocks and the fail-safe default engineering uses if you do not decide. Nothing here has been decided by engineering.

| Id | Decision | Blocks | Default until decided |
|---|---|---|---|
| FD-R01 | Create the GitHub repository `kiorly-radiology` (private) under the existing account and add it to the workspace map and CI. The local repo exists and is not pushed. | R-P0-2 onward, deploy path | Local only; nothing pushed |
| FD-R02 | Referral trust: is a platform-attested radiology referral enough, or does Egypt require the doctor's own signature (same question as eRx and Lab D-L04)? | Clinic issue side, marketing wording | Platform-attested, labelled "platform integrity, not a legal signature" |
| FD-R03 | Self-booking policy per modality in Egypt (which scans a patient may book without a doctor's referral; ionizing modalities especially) | marketplace booking flow | Self-booking blocked for every modality (catalogue literal `false`) |
| FD-R04 | Imaging software posture: Orthanc is GPL (run as a separate service, do not link); OHIF is MIT but not cleared or CE marked. Decide: (a) non-diagnostic viewer only, (b) buy or certify a diagnostic viewer, (c) a commercial PACS partner. Counsel and a clinical safety officer needed. | R-P0-5, R-P0-6 | Viewer shown as "not for diagnostic use"; diagnosis from the centre's own approved viewer |
| FD-R05 | Marketplace: which imaging services are listable, price display rules, commission model for imaging (same funds-flow gate as other verticals) | R-P0-10 | Flag launch-locked; no listing |
| FD-R06 | Edge Gateway: Windows, Linux or both; who deploys on site; a test modality or a vendor simulator licence | R-P1-1 | Simulator only; matrix status SIMULATED |
| FD-R07 | Teleradiology: radiologist licensing across jurisdictions, per-report payment, liability | R-P1-2 | Not built; flag locked |
| FD-R08 | Insurance: which insurers and which interchange format (no engine exists anywhere in the platform) | R-P1-3 | Cash and corporate account only |
| FD-R09 | Approve extracting shared plumbing from Lab and Pharmacy into one package (touches live products) | R-P1-9 | No change to Lab or Pharmacy |
| FD-R10 | Imaging storage: region and provider per market (Egypt on Huawei Cloud, UAE on AWS), retention beyond the 10-year floor, cost ceiling. Cross-border transfer of images stays off. | R-P0-5 production, data residency | Data pinned to country region; 10-year retention floor; no hard delete; no paid storage provisioned |
| FD-R11 | Critical findings: who is on the escalation chain per organisation, acknowledgement window per finding class, telephone fallback owner | R-P0-3 go-live | 30 minute levels, clinician then director then owner, manual phone fallback required (mirrors Lab D-L06) |
| FD-R12 | Radiology release policy: may a centre hold results until payment? | R-P0-8 | Never holds by default; critical findings are never held |
| FD-R13 | Package names and prices for radiology plans | subscription | No plans; entitlement keys only |
| FD-R14 | Google Drive: grant write access, or confirm the repo copy is the source until a human syncs it | spec section 29 | Docs stay in the repo; nothing claimed as published |

## Update 30 Nov 2026: decisions taken on the founder's instruction

The founder instructed engineering to proceed on every item with the recommended fail-safe default. That is recorded here as **defaults adopted for engineering, not as legal, clinical or commercial sign-off**. What this unblocked and what it did not:

| Id | Adopted default | Effect today | Still needs a human |
|---|---|---|---|
| FD-R01 | Create the private repo | Done: `mshall/kiorly-radiology` (private) | CI and deploy path |
| FD-R02 | Platform-attested referral, labelled as platform integrity | Implemented in referral code and docs | Counsel on whether Egypt requires the doctor's own signature |
| FD-R03 | Self-booking blocked for every modality; walk-in only through a country-policy list set by a Kiorly admin | Implemented and tested | The actual Egyptian allow-list (regulatory input) |
| FD-R04 | Viewer "not for diagnostic use"; Orthanc and OHIF candidates only | ADR-073; no Orthanc container was pulled or run | Licensing and clinical-safety decision; choice of viewer and PACS |
| FD-R05 | Marketplace flag launch-locked, no listing | Switches and gating implemented | Marketplace policy, commission and funds flow (counsel gate) |
| FD-R06 | Simulator only | Edge Gateway core tested with simulators | Test modality, deployment model |
| FD-R07, FD-R08 | Teleradiology and insurance not built | Ports and flags only | Licensing, insurers |
| FD-R09 | Do not touch live products | Fitness functions only on the new packages | Approval to extend them to Clinic, Lab, Pharmacy |
| FD-R10 | Region-pinned data, 10 year retention floor, no hard delete, no paid storage | Retention floor enforced in configuration | Provider, region, cost per market |
| FD-R11 | 30 minute levels with manual phone fallback | Implemented and tested | Named people per organisation |
| FD-R12 | Reports never held for payment by default | Implemented and tested (policy optional, never for critical findings) | |
| FD-R13 | No plans or prices | Entitlement keys only | Commercial packages |
| FD-R14 | Docs live in the repo | No Drive write attempted | Drive access, or a human sync |
