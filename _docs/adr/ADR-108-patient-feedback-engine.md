# ADR-108: Patient feedback engine (one review, asked once, by Kiorex)

**Status: Accepted (4 Dec 2026), built behind `kiorex.patient_feedback` (ON in kx-test); not deployed.**

## Context

The founder: "Patient feedback post their order is done through kiorex ... post patient check with a doctor or a pharmacy or a lab or dental or nurse or radiology, the patient will see a feedback form ... Overall Satisfaction 1 to 5, Friendliness of the doctor 1 to 5, Professionalism of the doctor 1 to 5 ... must go through a filter check ... no offensive vulgar words ... shown in the service provider's profile page and also in their quick profile in the marketplace listing."

Kiorex already had a `Review` (one rating, text, one per booking, 7-day edit window, Kiorly sync) and `ModerationCase`. Products (Dental, Radiology, Pharmacy, Clinic for Nurse and Physio) send review invitations through the MessagingHub (ADR-101) with a signed `sv1` survey link (contracts 1.61.0 SURVEY deep link, 1.63.0 survey page).

## Decision

1. **One engine, extended additively** (kiorex-platform `apps/api/src/feedback`). `Review` gains provider type, source, per-dimension stars, tags, optional 0-10 recommend, comment state, author label and reply time; `ModerationCase` gains kind, matched categories and the ops note. New tables: `ProviderRating`, `ReviewTypeConfig` (questions and tags per type, AR/EN, versioned), `ReviewLexiconTerm`, `ReviewSetting`, `ReviewReport`. The legacy `POST bookings/:id/review` keeps working and feeds the same aggregate.
2. **Only verified, completed services**, one review per service, editable for `editWindowDays` (7): a COMPLETED Kiorex booking, a DISPENSED or PARTIALLY_FULFILLED pharmacy order, a RESULT_RELEASED lab booking, a REPORT_RELEASED imaging booking, or a product's signed `sv1` invitation (the link proves the visit and is the key; no login; the same link edits inside the window).
3. **Asked once.** With the flag ON, `/survey/:token` (web and app) opens the review form. The 0-10 "would recommend" answer and the published comment still reach the product's own survey (`POST /vertical/v1/surveys/{surveyRef}/responses`, unchanged), so product NPS keeps working. Products stop building their own public survey pages.
4. **Dimensions are configuration** per provider type (CLINIC_DOCTOR, NURSE, PHYSIO, PHARMACY, LAB, RADIOLOGY, DENTAL), edited by ops or marketing; `overall` is always asked. Defaults: doctor and dental friendliness and professionalism of the doctor, explanation, waiting time, cleanliness, value, would recommend (dental adds gentleness); nurse punctuality, hygiene, gentleness; pharmacy availability, advice, speed, accuracy; lab collection comfort, punctuality, result turnaround; radiology comfort, preparation, report turnaround; physio progress and exercises. Optional tag chips per type.
5. **Filter before publishing, no AI by default.** Lexicon (EN, Arabic MSA/Egyptian/Gulf, Arabizi) with normalisation of case, Unicode compatibility forms, diacritics and tatweel, alef/yaa/taa-marbuta, Arabic-Indic digits, leetspeak, Arabizi digits, symbols inside words, spaced letters, repeated letters and masks; whole-word matching with English suffixes and Arabic clitics (no "Scunthorpe" matches). Personal data (phones in both digit sets, emails, national IDs, links, "my name is") is stripped and the comment published. Offensive language and health details hold the comment as PENDING_MODERATION with a ModerationCase; stars count while pending per `starsCountWhilePending` (default true). The form checks while the patient types and asks kindly to rephrase. An optional AI adapter (`kiorex.review_ai_moderation`, class AI) can only hold, never publish; no vendor is bound and it also needs `REVIEW_AI_MODERATION=on`.
6. **Ops queue** (ops console `/reviews`): approve, hide, or edit-mask (the mask must itself pass the filter) with a required reason; every decision and every configuration, lexicon and settings change is audited (the lexicon term itself is not copied into the audit log). Report-abuse button: one report per reporter; at `reportHoldThreshold` (3) the review goes back to moderation.
7. **Public display:** first name and last initial (or "Verified patient" for invitation links), "Verified visit", provider type only (never the service, the visit or anything clinical), provider reply. Profile: average, count, 5-1 distribution, per-aspect averages, sort (recent, highest, lowest), filter (stars, with comment), report. Listing card: stars, average and count, or "New" under `newBelowCount` (3). The "top rated" search sort is Bayesian-weighted ((C*m + sum)/(C + n), C = 5, m = 4.0).
8. **Providers** read and reply (one reply, editable, filtered, audited) over the signed product API: `GET /api/v1/vertical/reviews`, `PUT /api/v1/vertical/reviews/{id}/reply`. Kiorex has no provider login: each product's staff app is the console. The Clinic's existing REVIEW_REPLY_POSTED path stays.
9. **ProviderRatingUpdated** (contracts 1.64.0, producer kiorex, ids and numbers only) after every change, delivered to the product with `POST /vertical/v1/ratings` (signed, idempotent on eventId); `lowScoreReviewRef` on a new 1-2 star review lets the product open an internal complaint.

### schema.org AggregateRating (search-engine policy)

Google's review-snippet guidelines refuse self-serving reviews (a business marking up reviews about itself on its own site) and require the rated item and its reviews to be visible on the page. Kiorex hosts reviews of third-party providers, collected by Kiorex from verified patients: the eligible marketplace case. Decision: keep the public site's existing rule. `AggregateRating` only on a single provider's profile page (Physician, Dentist, MedicalBusiness, Pharmacy), only when the SEO setting `reviewMarkupEnabled` is ON and the visible review count is at least `reviewMarkupMinCount`, with the same numbers the page shows. Never on listing or collection pages, never individual `review` objects (kept in FORBIDDEN_KEYS), never on a provider's own Kiorly site. The SEO quality gate (`structured-data` check) already enforces this. NEEDS_HUMAN: the SEO owner re-reads the current Google guidelines before switching `reviewMarkupEnabled` ON in production.

## Alternatives

- Per-product public survey pages (KVF, `/feedback/`): rejected. The patient would be asked several times by several brands and ratings would never reach the marketplace.
- AI moderation by default: rejected (deterministic lexicon plus humans; an AI adapter only after its own review).
- Hiding a comment that contains a phone number (the old behaviour): replaced by stripping, so honest reviews are not lost.

## Consequences

- Human items: a native-speaker Trust & Safety owner reviews and extends the seed lexicon (Egyptian, Gulf, Levantine, Arabizi) and the Arabic wording of the questions; moderation staffing and a queue SLA before launch; the SEO owner decides `reviewMarkupEnabled`.
- Products may add `providerRef` to their sv1 links (optional) and serve `POST /vertical/v1/ratings` behind their `*.feedback` flag; their staff apps can show the provider console through the signed API.
- Migration `20270510090000_patient_feedback` is additive only.
