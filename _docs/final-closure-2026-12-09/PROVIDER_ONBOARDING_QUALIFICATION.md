# Provider onboarding qualification (V4.2 FINAL) — 9 Dec 2026

**Decision: NO-GO for unattended production onboarding.** Provider onboarding is PARTIAL: several capabilities are built and locally tested, but a provider cannot yet be taken from application to first useful transaction in every vertical without an operator. All platform onboarding flags stay OFF.

Statuses use the scope brief vocabulary. Only VERIFIED_COMPLETE counts as closed; **no row below reaches it** (nothing is deployed and signed-in verified).

## How a provider is created today (checked at `origin/main` on 9 Dec)
| Vertical | Self-serve sign-up | Otherwise | Status |
|---|---|---|---|
| Clinic / Nurse | Yes (`/public/signup`, OTP; Nurse flag-gated) | — | IMPLEMENTED_UNVERIFIED |
| Pharmacy | Yes (`onboarding/signup`, Passport claim, `pharmacy.module`) | operator seed `onboard-org` | IMPLEMENTED_UNVERIFIED |
| Lab | No production sign-up (NH-LB-016) | operator script `apps/api/src/seed/onboard-org.ts` | MISSING (needs engineering/ops) |
| Dental, Radiology | No public sign-up found | operator-run setup | MISSING |

## Capability matrix
| Capability | What exists | Status | Gap |
|---|---|---|---|
| Resumable application | applicant portal drafts + partner-onboarding step model (ADR-040/109) | IMPLEMENTED_UNVERIFIED (flag OFF) | Arabic/a11y review, upload malware path |
| Organisation, branches, staff, roles | provisioning templates per vertical, idempotent with compensation | PARTIAL | `ProvisioningPort` is a MOCK: no product exposes a signed provisioning endpoint |
| Credentials | E09 engine, credential steps, human verification | IMPLEMENTED_UNVERIFIED | Government/KYC checks are mocks (external) |
| Catalogue and prices of services | per-product catalogue imports (Pharmacy drugs/stock, Lab, Clinic price list) | PARTIAL | not driven by the onboarding run |
| Insurance | payer plans exist in products | PARTIAL | not an onboarding step |
| Devices | device registries exist (Lab gateway) | PARTIAL | not an onboarding step; no unqualified device |
| Migration | see MIGRATION_QUALIFICATION.md | PARTIAL | |
| Marketplace participation and storefront | partner connection steps with two-person approval, `MARKETPLACE_LISTING` step | PARTIAL | listing step mock in provisioning |
| Trial entitlements | product plan catalogues (`trial.standardDays` = 30) | IMPLEMENTED_UNVERIFIED | not verified per vertical in this pass |
| Training | none | MISSING | no training step or completion evidence |
| First useful transaction | Clinic derives completion from real data (first appointment and check-in) | IMPLEMENTED_UNVERIFIED (Clinic) | no equivalent signal for other verticals |
| Without direct DB changes | Clinic and Pharmacy: yes. Lab/Dental/Radiology: operator tooling | PARTIAL | |

## Evidence run in this pass (local, synthetic data)
- Platform onboarding unit + integration: 20 suites, 101 tests passed (before the full suite).
- Clinic onboarding (ON-04 / ON-05 / ON-08): 39 passed, 0 failed (fresh migrated and seeded database).
- Not re-run: Pharmacy, Lab, Dental, Radiology onboarding suites; joint Mode A–D Playwright (OB-33) and load (OB-34) remain open.

## To reach VERIFIED_COMPLETE (in order)
1. Signed provisioning endpoint in each product; replace the mock port.
2. Production sign-up for Lab, then Dental and Radiology.
3. Training, insurance and device steps with data-derived completion.
4. Joint E2E per vertical on a private stack, then deployed verification.
5. External: government registry, KYC, OCR and e-signature vendors; counsel (N-5 policy packs).

## Pricing and commercial controls (master prompt section 44)
| Requirement | Evidence | Status |
|---|---|---|
| Configurable plans, trials, founding cohorts, effective dates | Clinic/Pharmacy/Lab versioned plan prices with `validFrom`/`validTo`, `cohortKey`, price lock | IMPLEMENTED_UNVERIFIED |
| Maker-checker and role separation | platform price proposals (proposer cannot approve; `pricing_publisher`/super admin; append-only table with DB triggers); commission policies and rates two-person | IMPLEMENTED_UNVERIFIED |
| No retroactive commissions | rate versions apply from approval time or later; accruals store rule id and version | IMPLEMENTED_UNVERIFIED |
| Immutable historical snapshots | Clinic: publish only closed old rows by convention. **Now enforced by a DB trigger** (branch `v42/acquisition-binding`, not on `main`) | PARTIAL |
| Add-ons and discounts | present in parts (clinician extras, sponsored discounts, promotions) | PARTIAL: not audited end to end |
| Dental, Radiology, Nurse price proposals | price proposals cover Clinic, Pharmacy, Lab only | MISSING |
| Never restrict safety features or legally required record access | not re-tested in this pass | UNVERIFIED |

No commercial term, price or commission was created or changed.
