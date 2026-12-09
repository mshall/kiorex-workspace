# Kiorly Radiology: V4.2 FINAL qualification

Date: 9 Dec 2026. Repo `kiorly-radiology`. Baseline `85ce3b5`. Build SHA: `5b843e6` (commits `02a1dd5`, `81476fa`, `5b843e6`; `d87bf23` between them is the insurance session's).
Scope: master prompt section 37. Production is NO-GO. Launch-locked flags stay OFF; no flag default was changed. Synthetic data only.
Radiology integrates with an external or per-centre DICOMweb archive. **It is not a PACS** and does not claim to be.

Levels are from `MATURITY_RUBRIC.md` and are the implementer's own claim, **not a score**. Nothing is claimed at L4 or L5.

## Built in this pass

| Capability | Claim | Evidence |
|---|---|---|
| Held studies: listed with reason, re-checked against the archive, or set aside with a reason; never accepted by hand; a set-aside study is not matched or ingested again | L2 (screen passes the workspace axe journeys; its buttons are not browser-driven by a test) | `pacs-integration.ts`; `test/study-reconciliation.e2e.test.ts` (authorization, concurrency, second hold) |
| Studies without an order, listed only from an archive connection that belongs to this centre alone | L2 | same file. The tenant sweep caught an early version listing another organisation's studies from the shared default archive; fixed before any push |
| Patient match confirmation at registration (phone + name + date of birth) | L3 | `test/web-patient-confirm.e2e.test.ts` (browser, EN and AR); server rule unchanged |
| Financial Intelligence: booked revenue, cash, patient and insurer receivables, consumables, revenue after consumables, machine utilisation, with formula, basis, source, freshness, drill-down; unknown is not zero | L2 (screen passes axe in EN/AR, light/dark, phone; figures are not asserted in a browser) | `finance-intelligence.ts`; `test/finance-intelligence.e2e.test.ts` |
| Command center counts: held studies, identity or safety holds, failed transfers, unacknowledged critical results, machines out of service | L2 | same |

## Section 37: what already existed

Present with their own tests; not rebuilt: referrals and intake; patient registry and Passport scan; booking, scheduling and equipment downtime; safety screening; DICOMweb integration, modality worklist, MPPS and C-STORE (Orthanc test PACS); ingestion; authorised viewer access; priors; credentialed and structured reporting, signing, corrections; critical findings and escalation; referrer portal and accounts; analytics and turnaround; insurance, charges, invoices and ledger.

## Test results (local, private databases, with browser, Orthanc and ClamAV required)

- API: 393 pass, 0 fail, 0 skipped. Typecheck and the framework, domain, gateway, FHIR and adapter suites pass.
- Stack E2E: 25/25 on four consecutive runs. One earlier run ended in an unexplained Node crash with no captured detail.
- One local-only failure: `contracts-pin.test.ts` (vendored contracts 1.74.0 lags the local index 1.82.0). It exists without these changes; CI has no contracts checkout and skips it.
- CI and deploy: green on `f7bf859` (a later card-style commit that contains these three): https://github.com/mshall/kiorly-radiology/actions/runs/48376788548 ; deploy to kx-test https://github.com/mshall/kiorly-radiology/actions/runs/48377955454 (success). The runs for `02a1dd5`, `81476fa` and `5b843e6` themselves were cancelled by later pushes; `02a1dd5` was covered by the green run on `d87bf23`.

## Gaps left

1. The read model is local to Radiology. The shared Financial Intelligence and Action Center (`@kiorex/engines` 0.22.0) is **not adopted**.
2. Profitability stops at consumables: staff, equipment, reading fees and overhead are not recorded. Utilisation ignores downtime and needs configured opening minutes. Money is EGP only.
3. "Studies without an order" is not available on a shared or default archive, and one archive reached through two different addresses cannot be detected as shared. Attaching an unmatched study to an examination is done at the source, not in Radiology.
4. Policy L1 identity completeness needs `sex`; the API still treats it as optional. Not started; the identity session confirmed on 9 Dec that it is not building it, so it is unclaimed. The patient match confirmation step above was built here and should be counted once.
5. Real PACS and modality interoperability, safety-rule approval by a radiologist, and diagnostic-viewer validation are **EXTERNALLY_BLOCKED**. Teleradiology and cross-border reporting stay inactive.
