# Depth Master matrix, slice B (sections 03 rows 3-6, 8, 9; 09; 10; T02, T15), 12 Dec 2026

Status words: verified, partial, missing, broken, gated, blocked, deferred, n-a. Evidence labels as in the brief. Repos: kiorly-account (business site, PR 34, merged), kiorly-marketplace (patient site and API, PR 93).

| ID | Repo | Code ref | Status | Change | Test | Result | Evidence | Residual risk |
|---|---|---|---|---|---|---|---|---|
| 03.3 | account | `apps/kiorly-site/src/plans.ts` `renderSkeleton`, `mountPlans` | verified | stable skeleton while plans load; empty, failed, stale states with retry | `test/plans.test.ts`, e2e | pass locally and in CI (browser job) | LOCAL_VERIFIED | live contract only against fixtures, no DEPLOYED_TEST check of api.test.kiorex.com |
| 03.4 | account | `plans.ts` `computeSavings`, cadence switch | verified | monthly/annual toggle; saving computed in integer minor units (16.7% on the fixtures), never typed | plans.test.ts | pass | FIXTURE_TESTED | none known |
| 03.5 | account | `readSelection`, `writeSelection`, `client.ts onSelect` | verified | product, plan, cadence, country, channel survive deep link, refresh, language switch and auth return; join form prefilled | plans.test.ts, e2e | pass | LOCAL_VERIFIED | auth return tested with the site's own return flow, not a real identity provider |
| 03.6 | marketplace | `apps/web/src/styles/index.css` | verified | entrance animations and scroll reveal only translate, never opacity 0; card-kit fade overridden in app CSS (kit not edited) | `depth-slice-b.test.ts` | pass | FIXTURE_TESTED | measured paint timing not run (no Lighthouse locally) |
| 03.8 | account | `parsePlans` | verified | server contract revalidated client-side: malformed rows dropped, unknown module or status never rendered | plans.test.ts | pass | FIXTURE_TESTED | none known |
| 03.9 | account | `PRODUCT_IDS`, `renderPlan` | verified | six products; unpublished price shows quote or "to be announced"; no plan, commission, trial or discount invented | plans.test.ts, screens.test.ts | pass | FIXTURE_TESTED | commission wording needs counsel (existing gate) |
| 09 | account | `content.ts PLANS`, `renderCharges` | verified | pricing display states per section 09 | T02 in plans.test.ts | pass | LOCAL_VERIFIED | see 03.x |
| 10.1 | account, marketplace | wording table | verified | founder table applied in context, no global replace; rejected phrases absent from lp/info/referral/mobile Arabic | `depth-slice-b.test.ts`, `site.test.ts` banned wording | pass | FIXTURE_TESTED | translations reviewed by me, not a native reviewer |
| 10.2 | marketplace | `apps/api/src/site-plans/plural.ts` | verified | CLDR Arabic plurals for plan limits (0,1,2,3,5,10,11,100); business site `plural.ts` mirrors | `site-plans.unit.spec.ts`, `test/plural` in account | pass; api unit 2770 passed, 3 skipped | FIXTURE_TESTED | other Arabic count strings elsewhere not audited |
| 10.3 | both | glossary | verified | حساب كيورلي, جوازك الصحي, سجلك الطبي, رحلتك الصحية, التوأم الصحي, كيورلي للأعمال | glossary test | pass | FIXTURE_TESTED | mobile app jest not run (dependencies absent), JSON validated only: UNVERIFIED |
| 10.4 | both | one primary action | partial | trust pages carry one action; business pricing keeps one primary | structure tests | pass | BUILT | no per-view audit of every screen |
| 10.5 | both | editorial and internal warnings removed | verified | named offenders, "(draft)" and "قيد الإعداد" removed at source | absence tests | pass | FIXTURE_TESTED | other repos not scanned |
| 10.6 | both | no dead legal links; trust pages | verified | privacy, terms, support, complaints, refunds, data access, status as honest holding pages in both sites; no invented approval, number or certification | T15 tests | pass | FIXTURE_TESTED | the real legal text, support hours and complaint times need a human and counsel: BLOCKED |
| T02 | account | `test/plans.test.ts` | verified | pricing states and arithmetic | 1 file | pass | LOCAL_VERIFIED | |
| T15 | both | site.test.ts, depth-slice-b.test.ts | verified | no dead legal link | | pass | LOCAL_VERIFIED | |
| Known | account | axe dark-theme "en" e2e (2 tests) | broken | pre-existing on origin/main (color contrast of a listen line), not caused by slice B | | fails identically before my change | LOCAL_VERIFIED | open |
