# Competitive benchmark, public evidence only (12 December 2026)

Slice F, Depth Master section 11. Evidence label: **FIXTURE_TESTED is not applicable; every row is public-page evidence read once on the access date, UNVERIFIED beyond the page text.** Method: one fetch of the official public page per product with a fixed question set (search inputs, price visibility, account requirement, trust evidence, friction). The fetch returns page text only, so layout, flows behind sign-in, mobile apps and anything rendered by script were **not** observed. No competitor creative asset was copied; nothing below is a claim of Kiorly superiority.

Access date for every row: **2026-12-12**. Task for every row: "Reach the first useful step of the main patient or provider job from the public homepage, signed out, on the official site."

## Verified observations

| Product | Country, URL | Observed (signed out) | Account needed | Price visible | Trust evidence | Friction seen | Adaptation worth testing |
|---|---|---|---|---|---|---|---|
| Practo | India, practo.com | No doctor or location search box in the page text; browse by specialty cards; "instant video consultation" with a connect-time claim; links to Ray (clinic management) in the footer. | not stated | No consultation price on the homepage | "Verified doctors" and "confirmed appointments" labels; testimonials with no counts | Search is browse-led, not typed. Marketplace and clinic software are separate entry points. | K-03: a typed search above the fold plus a visible "for clinics" path (we have both; test whether the second raises provider registrations without lowering patient search starts). |
| Okadoc | UAE (en-ae path), okadoc.com | One search box "specialty, doctor, hospital or clinic". Country not stated in text. | not stated | not seen | ISO 27001, HIPAA, SOC 2 badges in the footer | Insurance and confirmation handling not visible on the homepage | K-04: put the insurance question in the search path and measure the insurer-match step (we do not infer coverage). |
| Altibbi | Arabic region, altibbi.com | Arabic content portal plus remote consultation by call or chat; doctor directory linked. | Yes, for a consultation (sign-in, phone registration, subscription, card) | Plans described as symbolic, the amount was not in the text | Licences and certifications listed; testimonials are identical and initials only (weak evidence) | Payment details asked before the first consultation | K-05: Arabic content as the entry to care (we have educational pages behind noindex SPA; test indexable article entry points, section 10). |
| Chefaa | Egypt, chefaa.com | Asks for the delivery location first, then medicine search or categories; prescription link in navigation. | Not for browsing; favourites and login need it | Yes, EGP prices on products | Licensed pharmacies statement | Location gate before content; prescription upload steps not visible in text | K-06: location-first versus search-first for pharmacy; metric time to first correct item. |
| Yodawy | Egypt, yodawy.com | Two starts: order by app (upload a prescription or add OTC) and monthly chronic refills; positions as pharmacy benefit manager with 15 partner insurers. | not stated | not seen | Insurer partner count | No delivery time or fees stated | K-07: chronic refill as a first-class path (provider-approved repeat care, section 06.8), measure repeat completion. |
| Epic MyChart | USA, mychart.org | "Find your MyChart" then "Log in with Epic ID"; family care listed as a feature without detail on proxy access. | Yes | n/a | n/a | Public page explains almost nothing about delegation | K-08: a public, plain explanation of delegation, revocation and access history (our "family and records" page), measure delegation setup completion. |
| Doctolib | France, doctolib.fr | Page text showed specialty and city shortcuts and an A-Z directory; search form not in the extracted text. | not stated | not seen | B Corp badge, links to official practitioner registers, phishing-warning page, legal pages | Slots and reminders not visible in text | K-09: link provider verification to the official register and publish a "how we verify" page (section 10 credibility pages). |
| Cliniko | Australia, cliniko.com | Public price per practitioner count (1: $45 to 26 to 200: $395 monthly), SMS credits listed separately at 10 cents, 30-day free trial, "no hidden fees". | Account to start trial | Yes, USD | 24/7 chat and email support claim | None in text | K-10: publish price tiers, message cost and trial terms side by side; metric plan-page to registration (pricing slice owns the data, section 09). |
| Jane App | Canada, jane.app/pricing | Three plans (CAD 59, 79, 99 monthly), unlimited free SMS reminders on two plans, "no free trial" but a demo account, free migration with guided onboarding, add-on prices listed. | Demo account | Yes, CAD, add-ons separate | n/a | Limits by "full-time practitioner" definition need reading | K-11: demo account without full registration (section 07 short demo inquiries), measure demo-to-registered conversion. Free assisted migration as an offer: cost it before testing. |
| SimplePractice | USA, simplepractice.com/pricing | Three plans (USD 49, 79, 99) with a 50% three-month promotion, 30-day trial, per-claim and per-application add-ons; reminder costs not stated on the page. | Account to start | Yes, USD | n/a | Promotion has a seven-day claim window | K-12: do not use time-pressure promotions (our rule: no invented discounts); measure whether plain annual savings display converts equal or better. |
| Fresha | UK/global, fresha.com | Consumer search and a "for business" entry; scale claims (130,000+ businesses, 1 billion+ appointments). | not stated | No fee or commission statement on the homepage | Self-reported scale, Capterra score | Fees not visible on the homepage | K-13: state commission and fees separately and plainly on the business pricing page (section 09). We publish no scale number we cannot support. |

## Not verified (marked unknown)

| Product | Reason | Status |
|---|---|---|
| Vezeeta (Egypt) | The official site answered HTTP 403 to automated fetch on both the Arabic home and the doctor listing. | **unknown**; requires a manual walkthrough on a real device. Provider density, fees, wait and insurance claims are not asserted. |
| Zocdoc (USA) | HTTP 403. | **unknown**. |
| CliniDo (Egypt) | HTTP 403. | **unknown**. |
| Healthgrades (USA) | HTTP 403. | **unknown**. |
| Dawi, Clinit, TabeebHub, SofClinic, Medicakare, Clinicy, Ray by Practo (beyond the footer link) | Not fetched in this pass (time). | **unknown**; list kept so a later pass covers them. |
| Same-day search, insurance match, post-cancellation next appointment, family result retrieval, first clinic setup, adding a branch, accepting a referral | These tasks sit behind sign-in or in apps; a public page read cannot observe them. | **unknown** for every product. Equivalent-device task timing needs an authorised walkthrough. |
| Paper, WhatsApp and Excel baselines | Needs time-and-motion observation of real front desks. | **unknown**; the pilot must collect it. |

## What this changes (each finding becomes a test)

Metric names refer to the first-party funnel (`apps/api/src/growth`); numbers are decision thresholds to be fixed after the pilot baseline, never claims.

| ID | Test | Metric | Decision rule |
|---|---|---|---|
| K-03 | Home hero A/B/C with search above the fold in all three (built, flag-gated, not started) | booking_started per eligible visitor; guardrails page_slow, page_error, cancellation | Ship B or C only if the confidence interval of the lift excludes zero at the planned sample and no guardrail breaches its margin; otherwise keep A. |
| K-04 | Insurance question in the search path (insurer chosen, not inferred) | insurer-matched profile to booking start rate | Keep if the rate rises and "no match" abandonment does not rise; never show coverage we cannot verify. |
| K-05 | Indexable reviewed health articles as an entry | organic sessions to search_started | Needs accountable clinical review first (section 10); no test before that exists. |
| K-06 | Pharmacy location-first versus search-first | time to first correct item, abandonment | Lower median time with equal completion wins. Owned by the pharmacy slice. |
| K-07 | Provider-approved repeat prescription path | repeat completion per eligible patient (mature cohort only) | Keep if completion rises without unnecessary visits (section 06.8). |
| K-08 | Public delegation explainer plus guided setup | delegation setup completion; revocations working next request | Keep if completion rises and cross-person errors stay zero (T07). |
| K-09 | "How we verify" page linked from profiles | profile to booking start, support contacts about identity | Keep if profile-to-booking does not fall and contacts fall. |
| K-10, K-13 | Business pricing page shows tiers, message costs, trial terms, fees separately | pricing view to registration start | Keep if conversion is not lower than the current page; unknown charges show "request a quote". |
| K-11 | Short demo inquiry versus full registration | inquiry to verified facility, time to first useful action | Keep if verified facilities per 100 visitors is not lower. |
| K-12 | No-promotion annual saving display versus a promotion | plan conversion, churn at 90 days | Do not run promotions without founder approval; this test uses display only. |
| K-14 | Equivalent-device walkthroughs of the eight tasks on Vezeeta, Zocdoc, CliniDo and one paper/WhatsApp baseline | task time, steps, errors | Human task. Until done, no claim of parity or lead. |

## Provider-led acquisition loop: what exists, what is a test

Read from code, not run end to end here (status UNVERIFIED for delivery; BUILT for the gates).

| Capability | State in the repositories | Gap or test |
|---|---|---|
| Provider booking links with a code the Clinic owns, registry states ACTIVE, PAUSED, REVOKED, a code nobody registered is ignored | BUILT: `apps/api/src/growth/links/link-registry.service.ts` | Test: a revoked link never decides a new booking (exists in the API specs; re-run on the pilot build). |
| Separation of purposes: TRANSACTIONAL, SECURITY, CLINICAL never need marketing consent; MARKETING needs flag, channel consent, no opt-out, no suppression, outside quiet hours, frequency caps | BUILT and unit-matrix tested: `growth/consent/consent-gate.ts` | Quiet hours default 21:00 to 09:00 Africa/Cairo in `growth-defaults.ts`. Test with a fixture clock across the DST change. |
| One sender for all channels, per-purpose provider order, failover | BUILT: `messaging/messaging.hub.ts` (sandbox providers) | Delivery status and retry caps need a pilot sandbox run; not run here. |
| QR codes for a provider link, embeddable widget, queue and result links, consented family invitations, one-tap rebooking | Widget app exists (`apps/widget`); QR rendering, queue and result links and family invitations were **not located** in this pass | Mark as missing or partial in the matrix (11.04 to 11.06); no sensitive health content may appear in any link or notification text. Build after the pilot baseline. |
| Distinct new activated accounts versus visits, repeat users and existing accounts; cost per completed first visit by organic, provider-led and paid | Not verified | Needs a cohort definition (see MEASUREMENT_AND_EXPERIMENTS.md section 3). |
