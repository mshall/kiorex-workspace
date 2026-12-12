# Measurement, experiments and performance budgets

Slice F, Depth Master sections 15, 05 and 14. Targets here are **proposed pilot hypotheses** from the founder prompt, not measurements. No baseline exists yet; nothing in this file is a result. Evidence labels: BUILT, FIXTURE_TESTED, LOCAL_VERIFIED, UNVERIFIED.

## 1. What may reach marketing analytics (BUILT, FIXTURE_TESTED)

Code: `kiorex-platform/apps/web/src/lib/marketing-events.ts` (new) and `src/public/analytics.ts` (hardened).

- Closed list of ten event names (`home_viewed`, `search_started`, `results_viewed`, `provider_viewed`, `booking_started`, `booking_confirmed`, `waitlist_optin`, `app_download_clicked`, `business_link_clicked`, `join_started`). Anything else returns null.
- Closed list of property names with enumerated values only: surface, locale, platform, variant (A/B/C), market, care_type, result_bucket (0, 1-5, 6-20, 21+), channel. A value outside its list is dropped, never "cleaned". A search term, name, contact, identifier, free text, URL or unknown key cannot be expressed.
- Nothing is pushed unless analytics consent is on record and the tag has loaded (`__kxAnalytics`), which already required consent.
- The page view that GA4 sends now carries `page_location` and `page_referrer` reduced to origin plus path (query string and fragment removed, identifier-like segments masked), `allow_google_signals: false` and `allow_ad_personalization_signals: false`. Before this change the tag would have sent the full URL including any query string.
- The first-party streams (`lib/growth.ts`, `lib/analytics.ts`) keep their own closed lists (already present, unchanged).
- Demo, test and staff traffic: the tag only loads when the SSR server writes ids (production only). Staff and demo exclusion in the first-party stream is a server rule not re-verified here (UNVERIFIED).

Tests: `src/lib/marketing-events.test.ts` (hostile payload with Arabic search text, email, phone, ids returns only the event name), `src/public/__tests__/analytics.test.ts`.

## 2. North stars (definitions to approve; no value claimed)

**NS1 Monthly completed care journeys** = distinct (patient, care episode) pairs in a calendar month (Africa/Cairo) where every *required* step for that episode type is resolved. A step is resolved when it is completed, **or** explicitly declined by the patient, **or** completed outside Kiorly with an attested record. Counted once per episode, never per step, never per booking retry.

| Episode type | Required | Optional | Declined counts as resolved |
|---|---|---|---|
| Doctor visit | confirmed booking, attendance recorded | prescription, diagnostics order, follow-up | prescription fulfilment, follow-up |
| Visit with prescription | visit above, prescription issued | pharmacy fulfilment | fulfilment (patient chose another pharmacy or none) |
| Visit with diagnostics | visit above, order accepted, result released and reviewed by the responsible clinician | patient viewed result | patient view |

Excluded: demo, test and staff accounts, cancelled and no-show episodes (counted separately as recovery), episodes still inside their open window (mature cohorts only: a visit is "mature" 30 days after the last required step is due).

**NS2 Weekly active facilities** = distinct verified facilities (not inquiries, not trials unless trials are counted separately) with at least one *meaningful operational action* in a calendar week: a booking created or changed by staff, a visit completed, an invoice or collection recorded, a lab or imaging result released, or a prescription dispensed. Logins, page views and report opens do not count. Facilities in a demo tenant do not count.

## 3. Funnels and cohorts

Patient funnel (hypotheses, from the prompt): search to profile at or above 45%, profile to booking start at or above 25%, start to confirmed at or above 75%, covered-area empty searches under 10%, eligible confirmation success at or above 99%, 90-day repeat booking at or above 25%, satisfaction at or above 4.5 of 5, displayed slot accuracy at or above 98%. Technical failures (a 5xx, a timeout) are logged as `page_error`/booking failure and reported separately from abandonment.

Provider funnel: registration completion at or above 70%, first useful task within 30 minutes of activation, trial-to-paid at or above 25% where trials exist, monthly churn under 3%, weekly active eligible facilities at or above 80%, relative no-show reduction at or above 15% against the facility's own baseline, eligible self-service onboarding at or above 70%.

Acquisition loop cohorts: a **distinct new activated account** is a patient identity first seen in the period that completed phone verification and one required step, de-duplicated across devices by the identity service; it is reported apart from visits, repeat users and existing accounts. Cost per completed first visit is compared for organic, provider-led (link, QR, widget, referral) and paid, with support minutes added to cost. Baseline, sample size and observation window are set when the pilot starts (UNVERIFIED: no pilot data exists).

## 4. Experiment framework

Server framework (BUILT, existing): `apps/api/src/growth/experiments`. Closed surface allowlist and denylist (no emergency, consent, price, clinical, payment surfaces), maker-checker start (a second person approves and starts), per-surface concurrency limit, guardrails with non-inferiority margins, sample-ratio-mismatch stop, guardrail-breach stop, planned sample and days, kill switch by stopping (assignment reads status on every call), assignments only with analytics consent.

Every experiment definition must state: hypothesis, eligible users, primary metric (a server metric key), guardrails, sample plan, stopping rule, rollback. The three homepage definitions live in code and are validated by a test: `apps/web/src/lib/home-experiments.ts`.

| Variant | What changes | Primary | Guardrails | Notes |
|---|---|---|---|---|
| A (control) | Existing particle illustration | `booking_started` per eligible visitor | `page_slow`, `page_error` | What every visitor sees today. |
| B | Booking, prescription, result, follow-up shown as a labelled example | same | plus `cancellation` | Always labelled "example"; never live data. Shown only in a live market. |
| C | Next real bookable slots of non-sponsored providers | same | plus `cancellation` | Renders only with at least one bookable slot; otherwise the visitor gets A and is not recorded as exposed. |

Search stays in the first column above the visual in all three (test: `first-render-essentials.test.ts`); on a 320 px phone the search precedes the visual in document order.

Flag status: the surface `landing.home.hero_layout` is added to the allowlist; **no experiment row exists, so every visitor is A.** To run it: create the experiment in the growth admin with variants `control`, `b`, `c`, a second person approves and starts, then link a flag key. A flag key for it must first be added to the contracts flag catalogue (dependency, not done here).

Gap (BLOCKED on a server change): the metric registry has no prelaunch opt-in metric (`waitlist_optin`). Until it exists no experiment may run in a market that is not live, and "booking_confirmed per eligible session" is available only as a read-out because it is keyed by booking, not visitor.

Do not declare a winner below the planned sample; review targets at day 30 and day 60; a projection is never reported as a measurement.

## 5. Performance budgets (LAB ONLY unless stated)

| Metric | Budget (proposal) | How measured now | Label |
|---|---|---|---|
| LCP, mobile p75 | 2.5 s | Lighthouse CI config `apps/web/lighthouserc.json` (simulated throttling, five SSR pages) and `apps/web/scripts/lighthouse-audit.mjs` | **LAB**. Field p75 requires real-user data from the pilot: UNVERIFIED. |
| INP | 200 ms | Not measurable in lab Lighthouse (it reports TBT, budget 200 ms warn). | **No INP measurement exists**; TBT is a lab proxy only. |
| CLS | 0.1 | Lighthouse assertion, error level | **LAB**. |
| Search API p95 | 500 ms | Not measured in this slice | UNVERIFIED. Needs a controlled synthetic run with stated dataset size, traffic and window. |
| Booking API p95 | 800 ms | Not measured in this slice | UNVERIFIED. |
| Availability 99.9% | goal | n/a | UNVERIFIED. |

Rule for any later figure: state traffic, dataset, device or throttling profile and window; name it lab or field; keep third-party time apart.

## 6. Evidence tooling

`scripts/depth-audit-pages.mjs` (this repository): real-browser run over a page list at widths 320, 360, 390, 430, 768, 1024, 1440 in light and dark, in four modes (normal, script blocked, reduced motion, animations removed). Records overflow, direction, axe WCAG 2.2 A and AA violations (serious and critical fail), target sizes (under 24 px fails, under 44 px is counted as advisory), keyboard focus indicators on the first six tab stops, and whether the primary control is visible and opaque on the first frame and after settling. Results are in `_docs/depth-master/evidence/F_EVIDENCE.md`.
