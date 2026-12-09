# Kiorly Dental: V4.2 FINAL qualification (implementer's evidence)

Date: 9 Dec 2026. Repo `mshall/kiorly-dental`. Baseline `8920767`. Build SHA `522bfd372b692ffc09c7bfafa310bef1dcc5f080`.
Scope: master prompt section 36. Production is NO-GO. Launch-locked flags stay OFF; every `dental.*` flag is off by default and `dental.enabled` is still set per practice by a Kiorly admin (GDN1). Synthetic data only.

Levels follow `MATURITY_RUBRIC.md` v1.0.0. The rubric says implementing sessions do not score themselves: **the levels below are claims for the independent qualification workstream to check, not scores.** Nothing is claimed at L4 or L5.

## Release evidence

| Check | Result |
|---|---|
| CI on `522bfd3` | [success](https://github.com/mshall/kiorly-dental/actions/runs/48372337756) |
| kiorly-pay-compat | [success](https://github.com/mshall/kiorly-dental/actions/runs/48372338146) |
| checkout-integrity | [success](https://github.com/mshall/kiorly-dental/actions/runs/48372338437) |
| Deploy to kx-test | [success](https://github.com/mshall/kiorly-dental/actions/runs/48373237505) |
| kx-test, unauthenticated | `/app/`, `command.js`, `chairside.js` return 200; `/v1/command-center` returns 401. No signed-in verification |
| Local before push | typecheck clean; domain unit 54/54; integration 252 pass, 1 skipped, 0 fail (real PostgreSQL, browser required); e2e:stack 5/5; compat:pay OK |
| Local-only failure | API unit test "contracts pin lags the contracts index by at most one minor": pin 1.73.0, sibling checkout has 1.82.0. It failed before this work; CI has no sibling and passes |

## Built in this pass (L3 claimed: authorised API and AR/EN UI, real-database negatives, local browser run; deployed but not verified)

| Capability | What it does | Evidence |
|---|---|---|
| Financial quotations | Persisted, versioned, one open per plan; accepting is a money decision only (never plan acceptance or consent); guardian for minors; stale or expired refused; content immutable in the database | `quotations.ts`, migration 015, `v42-commercial.e2e.test.ts` (parallel issue), browser journey |
| Material traceability | Lots, use on patient and tooth, recall, trace; recalled, expired and over-used refused under a row lock by a database trigger; use is append-only | `materials.ts`, same test (last-unit race, trigger backstops), browser journey |
| Command center | revenue booked, cash collected, receivables with ageing, accepted-not-invoiced, quotation acceptance, chair utilisation, gross margin, claims outstanding; formula, basis, currency, period, source, freshness, actual/estimate, drill-down rows that sum to the figure; unknown cost never zero | `command-center.ts`, same test (reconciliation, permissions) |
| Procedure profitability | Invoiced, recorded material and lab cost, gross margin per procedure | same |
| Business action center | 9 rules; assign, start, complete, dismiss, history; verified only when the next scan no longer sees the problem; only an administrator dismisses a P0 | `action-center.ts`, same test (parallel scans), browser journey |
| Chairside workspace | Accepted work, consent state per item, chart and perio status, record material, complete session | `views/chairside.js`, browser journey (recall badge), axe |
| Patient presentation | Plain-language phases, quoted price or labelled estimate, consent notice, print; no internal notes | `views/chairside.js` (`/present/:plan`), axe, browser journey |
| Registration policy at intake | Shared completeness policy (`@kiorex/patient-identity`, dental) for independent practices; no mandatory mobile or national ID; guardian workflow; no placeholders. Integrated departments keep only the reference | `patients.ts`, same test. API only: the intake form does not yet offer the workflow or no-mobile reason |

Browser run: axe (WCAG 2.2 A/AA and best practice), strict CSP and no horizontal scroll at 375 px, EN and AR, light and dark, including the five new routes.

## Already existed (found with tests, not rebuilt, not re-qualified beyond the full suite)

Odontogram, periodontal charting, phased treatment plans with dependencies, sessions and options, presentation and acceptance with consent, estimates and PDF, signed notes, consents and prescriptions, imaging requests through the Radiology port, lab work orders, sterilization traceability and recall, implant site lifecycle (fixture lot), orthodontic case states, endodontic, paediatric and surgery records, scheduling, calendar, online booking and waitlist, recalls and follow-ups, instalments, invoices and ledger, Kiorly Pay (locked), manual insurance claims and pre-authorisation, KPIs and reports, unscheduled-treatment worklist, inventory, patient feedback.

## Gaps (open)

| Gap | State |
|---|---|
| Dental imaging viewer and device integrations | Not configured. Requests go through the Radiology port, flag OFF. EXTERNALLY_BLOCKED |
| Insurance | Manual tracking only; live insurance flag OFF |
| Lab work orders linked to plan items | PARTIAL: lab cost reaches margin through case costs entered by hand |
| Receivables ageing | PARTIAL: invoices have no due date, so ageing runs from the issue date |
| Chair utilisation | Estimate: scheduled time, Saturday to Thursday week fixed in code |
| Command center scale | Computed in memory per request; no load test. UNVERIFIED |
| Quotations | No events emitted, no quotation PDF (the presentation page prints), no patient e-signature |
| Material use | Not linked to the general inventory stock count |
| Registration floor | Platform and vertical policy only; no organisation or branch override |
| Shared packages | `@kiorex/contracts` pinned 1.73.0 (sibling 1.82.0). `@kiorex/engines` moved to 0.22.0 (see below) |
| Patient CSV import | Dental has no bulk patient import path, so the shared CSV import policy has nothing to apply to here |
| Arabic header | Shows two logos side by side in the app shell (seen on screens that existed before this pass too). Cosmetic, not fixed |
| Deployment (L4) | Signed-in verification on kx-test, recovery measurement and monitoring not done |
| Clinical review (L5) | No dentist has reviewed workflows or wording; no real-operation evidence |

## Addendum: shared Financial Intelligence (`@kiorex/engines` 0.22.0)

Build SHA `062173e` (tarball sha256 `43c68440831dcacc56e2dbd9afd4e86b5a254bb2a13b962f3b89843c731e96f6`, matched before vendoring). [CI](https://github.com/mshall/kiorly-dental/actions/runs/48376310882) success. The [kx-test deploy](https://github.com/mshall/kiorly-dental/actions/runs/48377333513) that followed carried this commit and one later card-style commit (`9e56529`, another session). Unauthenticated: the new static files return 200, `/v1/fi/actions` returns 401. Local: typecheck clean, integration 257 pass / 1 skipped / 0 fail, e2e:stack 5/5, compat:pay OK; the contracts-pin unit test still fails locally only.

Flag `dental.financial_intelligence`: launch-locked, **OFF** for every practice, 404 when off. L3 claimed (authorised API and AR/EN UI, real-database negatives, local browser run).

| Item | State |
|---|---|
| Adapter | Booked revenue, discounts, collections, refunds, receivables complete; direct cost partial (recorded materials and lab only). Operating expense, payables, cash, inventory value not supplied: shown as not available |
| Detectors | Unbilled work, price mismatch, late claims, supplier price rise, expired stock, unprofitable procedure, idle chair. Discount limit, unallocated payments and duplicate refunds are shown as not checked |
| Action center | Engine store and state machine (migration 016); maker is not checker; assignee executes; executor does not verify |
| Tests | `fi.e2e.test.ts` (flag off, reconciliation, tenant RLS, permissions per command, append-only history), browser journey and axe |

Limits: unbilled work is detected only for items completed from this release (older ones have no completion date); the price check judges only invoices issued after the current price list; no branch dimension; no daily scheduler (detection is run from the screen) and no briefings (MessagingHub templates not provided); the flag key is not yet in the contracts catalogue; the Command Center now shows the product's own money cards and the shared ones (they reconcile on revenue and cash), and operational actions stay in Dental's own action center while financial findings use the shared one: both are candidates to merge.

## Verdict

Code for section 36 server and staff screens is in place and passes local and CI checks. **Not production ready: NO-GO**, pending independent qualification, signed-in test-environment verification and clinical review.
