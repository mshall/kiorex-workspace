# Landing pages V2: final report (10 December 2026)

Brief: "Kiorex & Kiorly AI-powered Landing Pages and Shared Marketing Motion Platform, V2". Nothing here is deployed; both pages are on branch `landing/v2` awaiting review.

**Verdict: both pages are built and pass local checks. The brief is NOT fully met: source-derived template reuse is blocked on a licence, and release gate 5 is only partly run.**

| Page | Repository and path |
| --- | --- |
| Kiorex (patients) | `kiorex-platform` `apps/web/src/pages/LandingPage.tsx` |
| Kiorly (providers) | `kiorex-account` `apps/kiorly-site` |
| Shared motion kit, care icons | workspace `_marketing/`, `_brand/icons/` |

Merging to `main` in platform or account runs CI and then deploys to kx-test automatically. No production deploy is involved.

## 1. Source-to-target inventory (seven templates)

The archive has no licence text (only "covered by your uberdesigner template licence") and the target repositories are public. No template source, shader, image,
font or other asset was copied. Each effect family was written from scratch from the brief's description. So every row is **partially implemented**: the effect
exists, source fidelity is **blocked**. No side-by-side vendor comparison or video was recorded.

| Template | Original substitute | Used on |
| --- | --- | --- |
| Nacre (assistant orb) | `scenes/orb.ts` | assistant chapter, both |
| Cell.core (molecule / infinity) | `scenes/molecule.ts` | Kiorex hero |
| Tallyn (light, dashboard, workflow) | `scenes/light.ts`, `ui.ts` tilt and board, card kit | Kiorly hero and surgical board |
| Haelith (reveal, glow button, beam) | `scenes/beam.ts`, `.kxm-glow` | final CTA, Kiorly operations |
| Your Sphere (ecosystem) | `scenes/orbit.ts` | both |
| Iris (camera, point cloud) | `scenes/iris.ts` | anatomy chapter, both |
| KnowSugar (particle morph) | `scenes/grain.ts` | health story, both |

Not reproduced: the template glow light map, shared offscreen tile glow renderer, smooth-scroll library, chart interactions, prism splitting, marquees, template copy, prices and statistics.

## 2. Architecture and dependencies

`_marketing` (vanilla TypeScript, no runtime dependency) is copied into each product by `vendor.cjs`; contract and how to add a scene, product or node are in its README.
Kiorly also vendors the static card kit (`_brand/cards`, ADR-112). Kiorex reuses the card styles already in the app. No new npm dependency, no second dashboard engine, no new API.
Reuse evidence: the same kit builds in a React app and a static CSP site; `landing-directory.test.tsx` adds a future care category through config only;
`node --test _marketing/test/marketing.node.test.mjs` (6 pass).

## 3. Routes, CTAs and capability matrix

| Capability | Kiorex (patient) | Kiorly (provider) | Status | Owner of data |
| --- | --- | --- | --- | --- |
| Find a doctor, booking | existing routes | clinic product | live (existing) | platform API, Clinic |
| Dental, pharmacy, lab, radiology, nursing | care directory, opens only when its public flag is true | six vertical cards, join form | per flag / available through onboarding | each product |
| Surgical care | preview chapter; link only if `kiorex.surgical_care` is on | preview chapter, demo board, "Request a demo" to `#join` | **preview, not launched** | Partner Portal (planned) and provider HIS |
| Medical travel | not shown | not shown | out of scope: not verified or enabled | none |
| Surgical case intake, quotes, provider surgical onboarding | not collected | stated as planned in the Partner Portal | not built | none |
| AI assistant | scripted demo | scripted demo | not generally available | none |
| Anatomy | generic particle illustration | same | illustration only | Health Twin engine is not embedded |
| Pricing | not on this page | existing live plans, unchanged | live from platform | Kiorly admin |
| Sign-in, join | existing | existing | unchanged | Passport, lead API |
| Doctor on demand, urgent care, hospital product | excluded | excluded | no evidence of availability | none |

No medical data is collected by either page; the Kiorly demo workspace and boards are labelled demo data and send nothing.

**Surgical care.** Journey shown: inquiry, assessment, quotation, coordination, follow-up, with an owner per step and a plain HTML fallback. It is a presentation of a planned
journey: no case state machine was verified or changed. Launch is blocked on a real intake, quotation and consent workflow.

**Dental and surgical icons.** Canonical paths in `_brand/icons/care-icons.ts` (`TOOTH_PATH`, `SURGICAL_PATH`). Kiorex: `ToothIcon`, `SurgicalIcon` replace the smiley in the care tabs,
care cards, services and dental pages. Kiorly: sprite symbols replace the old tooth path. Checked by eye at 16, 20, 24 and 32 px, light and dark. Other apps were not migrated.

## 4. Visual evidence

`screens/` holds both pages in English light and Arabic dark on desktop, and English dark and Arabic light on mobile (first screen only). No video walkthrough.

## 5. Tests and measurements

Local macOS, system Chrome.

| Repository | Result |
| --- | --- |
| platform | web, ops, widget lint and typecheck pass; builds, public budget (102.2 KB gzip, budget 120) and `check:bundles` pass; unit: web 527, ops 508, widget 13; landing Playwright 16/16 |
| account | `tsc -b` pass; Vitest 546 pass, 10 skipped; kiorly-site Playwright 44/44; SEO test-build and production-build validators 0 issues |
| both | axe WCAG 2.1 AA clean in the suites; reduced motion and WebGL-disabled give still frames or fallbacks; no horizontal scroll at 320 to 2560 px; no external requests |

Bundle: Kiorex landing chunk 27.5 KB, motion chunk 20.9 KB (raw). Kiorly `scenes.js` about 25 KB, `site.js` 60 KB, CSS 63 KB (raw).
Lab measurement on local production builds (no throttling, so **not** Core Web Vitals): LCP 104 to 496 ms, CLS 0 on Kiorex and at most 0.029 on Kiorly. INP not measured.

Defects found and fixed on the way: layout shift 0.233 when the ecosystem mounted; the iris frozen beside the body reveal; 320 px overflow; Kiorly dark-theme contrast
(already present on the old page).

## 6. Status by class

- **Implemented and verified:** both pages' chapters, EN/AR, light/dark, desktop and mobile, preview and demo labelling, care icons, shared kit.
- **Implemented, untested:** Safari, Firefox, real phones; WebGL context loss in a browser; memory over repeated mounts; Lighthouse (not run locally, CI runs it); live lead and plans against kx-test.
- **Partial:** all seven template families (original substitutes); anatomy (illustration, no Health Twin or Sagitta preview); video and comparison evidence.
- **Blocked:** source-derived reuse (licence); surgical care launch; assistant availability.
- **Out of scope:** production deploy, flag changes, medical travel, new APIs.

## 7. Needs a person

1. Does the uberdesigner licence allow its source or assets in a public repository? If yes, source fidelity can be added.
2. Native Arabic and brand review of the new copy.
3. Removed from the Kiorex page: the old "story" and "Designed for patients" sections. Confirm.
4. Whether to show a surgical "Preview" chapter publicly at all.

## 8. Release and rollback

1. Review and merge the three pull requests (workspace first: it is the source of the vendored copies).
2. Platform and account `main` deploy to kx-test after CI. Smoke test `/`, `/en`, and the Kiorly `/ar/` and `/en/`: sign-in, join form, plans, language and theme switch.
3. Rollback: revert the merge commit in the affected repository; the previous page is in git history. No migration, flag or data change is involved. Asset names are content-hashed, so no manual cache step beyond the pipeline's usual one.
