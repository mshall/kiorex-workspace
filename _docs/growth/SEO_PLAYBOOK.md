# SEO playbook: Kiorex and Kiorly public sites

Status: 1 Dec 2026. Audit and hardening pass. Written for the founder and for any agent that touches a public page. Nothing here was deployed except the TEST site buckets named in section 6. Every claim below says whether it was **verified** (a command or a live request, with the result), **built** (code and tests, not seen live) or **open**.

## 1. Rule of the house

Only two surfaces may ever be indexed: the **Kiorly marketing site** (`kiorly.com`) and the **Kiorex public marketplace pages** (`kiorex.com/{ar,en}/{cc}/...`). Everything else (patient SPA shell, ops consoles, Passport, Kiorly Home, Clinic, Pharmacy, Lab, Radiology, staff app, every API, every test or staging host) is `noindex` in three layers: HTTP header, `<meta name="robots">`, and `robots.txt` with `Disallow: /`. No sitemap lists them. Regulated wording is untouched: no page claims eRx is integrated or legally valid, no medical claims, no prices, ratings or reviews unless real data exists (the marketplace emits `aggregateRating` only from visible, verified reviews above a configured minimum; the Kiorly site emits none).

## 2. Inventory

| Surface | Host (test / production) | Source | Indexable in production | Test state (verified live 1 Dec 2026) |
|---|---|---|---|---|
| Kiorly marketing site (AR/EN, one rich page per language, join form, live plans) | `test.kiorly.com` / `kiorly.com` | `kiorex-account/apps/kiorly-site` (static, S3 + CloudFront, registry id `kiorly.marketing`) | **Yes** (`/ar/`, `/en/`) | `robots.txt` Disallow, `X-Robots-Tag: noindex, nofollow`, `<meta robots noindex,nofollow>`, no sitemap |
| Marketplace public pages (home, specialty hubs, city/district, doctor, nurse, clinic, pharmacy, lab, same-day, telemedicine, locations) | not deployed on test / `kiorex.com/{ar,en}/{cc}/...` | `kiorex-platform/apps/web/src/public` rendered by the Kiorex API image (SSR role, `apps/api/src/public-site`); design in `kiorex-platform/Docs/SEO.md` | **Yes**, per page (thin-page guard, lifecycle rules) | SSR not deployed on kx-test (built, tested, measured in the earlier package, see 5.2) |
| Kiorex patient web SPA (search, booking, account) | `test.kiorex.com` / `kiorex.com` for signed-in routes | `kiorex-platform/apps/web` | No (shell is noindex; public pages are the SSR ones above) | `X-Robots-Tag` yes; `robots.txt` was **403 XML** (S3 AccessDenied), now 200 Disallow (fixed and synced) |
| Kiorex ops console, Kiorly admin edition | `admin.test.kiorex.com`, `admin.test.kiorly.com` | `kiorex-platform/apps/ops` | No | header yes; `robots.txt` now 200 Disallow (synced); meta added in source (live after the next deploy) |
| Passport (sign-in, account) | `passport.test.kiorex.com` | `kiorex-account/apps/dev-idp` (server rendered) | No | header yes; `robots.txt` was 404, route added in source (live after the next deploy) |
| Kiorly Home | `app.test.kiorly.com` | `kiorex-account/apps/kiorly-home` | No | `robots.txt` now 200 Disallow (synced) |
| Pharmacy web, Lab web | `pharmacies.test.kiorly.com`, `labs.test.kiorly.com` | `kiorly-pharmacy/apps/web`, `kiorly-lab/apps/web` | No | `robots.txt` now 200 Disallow (synced) |
| Clinic web (staff app, public booking page `/b/:slug`, registration QR `/register/:token`, reschedule `/r/:token`) | `clinics.test.kiorly.com` and the legacy CloudFront host | `clinics-management/apps/web` | No (see 4.3) | meta and robots.txt added in source (live after the next Clinic deploy; the live Clinic was not touched) |
| Radiology web, staff app web export | none yet | `kiorly-radiology/apps/web`, `kiorly/public` | No | meta and robots.txt in source |
| Widget (embeddable booking) | host of the partner | `kiorex-platform/apps/widget` | No | not an indexable page |
| APIs, webhooks | `api.`, `webhooks.` | n/a | No | header on every response in test |

`scripts/seo/guard-noindex.mjs` fails (exit 1) if any listed authenticated app loses its robots meta or its `public/robots.txt`. Run it before a release: **all 8 apps OK** on 1 Dec 2026.

## 3. The switch: how production turns indexing on and tests stay off

There is no single global flag by design: each layer fails closed on its own, so one wrong value cannot expose the test environment.

| Layer | Test, pilot, staging (default) | Production (launch) |
|---|---|---|
| Kiorly site build | `KIORLY_SITE_ENV` is not `prod` -> `KIORLY_INDEXABLE` defaults false: meta `noindex,nofollow`, `robots.txt` Disallow, no `sitemap.xml` | build with `KIORLY_SITE_ENV=prod` (or `KIORLY_INDEXABLE=true`) and the registry origin `https://kiorly.com`: meta `index,follow`, `robots.txt` Allow + Sitemap, `sitemap.xml` with ar/en/x-default |
| Marketplace SSR (API image) | `SITE_ENVIRONMENT` is anything but `production`: `Disallow: /`, empty sitemaps, `X-Robots-Tag` and meta noindex on every page | `SITE_ENVIRONMENT=production`, `SITE_CANONICAL_HOST=https://kiorex.com`, feature flag `growth.ssr_public_pages` ON for the market, CDN routes `/{ar,en}/*`, `/robots.txt`, `/sitemap*.xml`, `/_p/*` to the API origin (the CDN module `site_enabled` input), `SITE_CDN_PURGE_MODE=real` |
| CDN header (new, tofu) | `edge.noindex = true`: `X-Robots-Tag: noindex, nofollow` on every host | `edge.noindex = false` **and** the host is marked `indexable = true` in the `services` map (only `kiorly.marketing`; add the marketplace host only if it is served as a static site). **Every host not marked `indexable` still sends noindex in production.** Before this change, `edge.noindex = false` removed the header from every host including admin and Passport |
| App shells | always meta noindex + robots.txt Disallow in source | unchanged, they never switch on |

Tofu change (validated with `tofu validate` for test, pilot and prod; no plan, no apply): `modules/static_site/aws` gained `indexable` per site and a second response-headers policy `site_noindex` (count 0 while `noindex` is true, so the test plan is unchanged); `modules/static_site/huawei` sends the header per site when the host is not `indexable`; the `services` type gained `indexable` in the stack module and the three env variable files. When `kiorly.marketing` is added to `envs/prod`, write `"kiorly.marketing" = { type = "static", with_api = false, rewrite = "directory", indexable = true }` and keep `edge.noindex = false` only in the production launch environment (pilot stays `true` until general availability).

## 4. What was done, per site

### 4.1 Kiorly marketing site
Already in place before this pass (verified in code and tests): unique per-language title and description, canonical, hreflang ar/en/x-default, Open Graph and Twitter large-card with a 1200x630 share image (JPEG, alt text), RTL, `sitemap.xml` and `robots.txt` by environment, one h1 and ordered headings, skip link, `lang`/`dir`, inline-SVG art (no image requests), self-hosted fonts with preload, strict CSP, language chooser at `/` for crawlers, 404 page that is noindex, directory rewrite so `/ar` and `/ar/` work, no analytics or tracking at all (so there is no consent config to gate yet).
Added now: a single JSON-LD `@graph` per language (Organization with `@id`, WebSite, WebPage with `isPartOf`/`about`/primary image, one `SoftwareApplication` for each available product (Clinic, Pharmacy, Lab, Nurse, the staff app), FAQPage). Dental and Radiology are coming-soon and are **not** marked up; no `offers`, `price`, rating, review, contact data or SearchAction (the site has no search; Google retired the sitelinks search box in 2024). The root chooser page now declares the root URL as its canonical in its structured data too. Test added in `test/site.test.ts`; the whole kiorly-site suite passes (65 tests).

### 4.2 Authenticated apps
Meta noindex plus `public/robots.txt` in: Kiorly Home, patient SPA (robots only; the shell already had the meta), ops console, Pharmacy web, Lab web, Radiology web, staff app web, Clinic web. Passport: `X-Robots-Tag: noindex, nofollow` on every response (also the OIDC provider's own pages), `GET /robots.txt`, and the meta tag in the page template; test added (`root-and-404.test.ts`, 13 dev-idp tests pass).

### 4.3 Clinic public pages (booking page, QR registration)
`/b/:slug` (public booking page), `/register/:token` (QR registration, carries a token), `/r/:token` (reschedule link) are client-rendered inside the Clinic SPA. **Decision: noindex.** A token URL must never be indexed, and the booking page is a thin client-rendered shell that would compete with the server-rendered doctor and clinic pages on Kiorex. If the founder wants clinic pages to rank on their own, the correct design is a server-rendered public profile (the Kiorex SSR `clinic` template already exists and reads the same data), not indexing the SPA. Open decision, not done.

### 4.4 Marketplace public pages
Built before this pass (code and tests per `kiorex-platform/Docs/SEO.md`; verified now by reading, not by a live request): canonical convention and 301s, hreflang ar/en/x-default, sitemap shards with real `lastmod`, thin-page guard, `X-Robots-Tag` on every non-indexable page, JSON-LD (Organization, WebSite, BreadcrumbList, CollectionPage, ItemList, Physician, Dentist, MedicalBusiness, MedicalClinic, Pharmacy) with a forbid list (no telephone, e-mail, street address, price, review objects, `sameAs`), rating markup only from visible reviews, images with width/height and `loading` rules, critical CSS inline, self-hosted fonts with `size-adjust` fallbacks, hydration budget, cache headers (`s-maxage=300, stale-while-revalidate=3600`, ETag), 404/410/301 lifecycle, FAQ blocks as native `<details>`.
Deliberate gaps, kept: **no FAQPage markup** (Google shows FAQ rich results only for a few authority sites; the markup adds risk), **no SearchAction** (the search results page is a private SPA route and is noindex), no `offers` (fees are indicative). Open from that design: Search Console verification, `SITE_IMAGE_CDN` resizer for AVIF/WebP doctor photos, real CDN purge, root `/` routing, CMO copy review of titles and FAQ.

## 5. Measurements

### 5.1 Kiorly site (this pass, Lighthouse 13.6.0, headless Chrome, simulated slow 4G mobile and desktop, production build served locally with gzip/brotli and CloudFront-like cache headers)
| Page | Form | Perf | A11y | Best practices | SEO | LCP | CLS | TBT |
|---|---|---|---|---|---|---|---|---|
| /ar/ | mobile | 100 | 100 | 96 | 100 | 1.4 s | 0 | 0 ms |
| /ar/ | desktop | 100 | 100 | 96 | 100 | 0.49 s | 0.001 | 0 ms |
| /en/ | mobile | 100 | 100 | 96 | 100 | 1.16 s | 0 | 0 ms |
| /en/ | desktop | 100 | 100 | 96 | 100 | 0.43 s | 0.025 | 0 ms |

After the JSON-LD change the same page set scores the same (/ar/ mobile 100, 100, 98 over three runs; the 98 is run noise, LCP 1.4 to 1.9 s; the page is 251 KB transferred, of which the Arabic fonts are 89 KB brotli). Best practices 96 in both runs: the only failing audit is "errors in console", caused by the build pointing the plans and lead endpoints at a fake host (`*.example`) so the live plans request fails; it is a test artefact and is **not verified** against the real API. Lab scores are not field data (section 8).
JSON-LD validated with `scripts/seo/validate-jsonld.mjs` against the downloaded schema.org vocabulary (types exist, every property is defined for its type, forbidden claim properties absent): 3 pages, 0 issues; a bad sample (unknown property, rating, telephone, wrong-type property) is rejected with 5 issues, so the check is not vacuous. It is a vocabulary check, not Google's Rich Results Test (which needs a public URL; open item).

### 5.2 Marketplace SSR
Not re-measured in this pass (it needs the API, a database and a seeded catalogue; none was started, to avoid touching shared stacks). The earlier measurement is recorded in `_docs/security/PHASE34_PERFORMANCE.md`: 20 of 20 page/locale/device combinations scored 99 or 100 performance and 100 in the other three categories, LCP at most 692 ms on the slow-4G mobile profile. Re-run before launch: `node apps/web/scripts/lighthouse-audit.mjs --base http://localhost:4000`.

### 5.3 Live checks on the test hosts (1 Dec 2026, curl)
`robots.txt` is 200 `Disallow: /` on `test.kiorex.com`, `admin.test.kiorex.com`, `admin.test.kiorly.com`, `app.test.kiorly.com`, `pharmacies.test.kiorly.com`, `labs.test.kiorly.com`, `test.kiorly.com`. `X-Robots-Tag: noindex, nofollow` present on all of them (including the 404 of `test.kiorly.com`). `test.kiorly.com/ar/` carries the new structured data (5 applications). HTML and CSS come back gzip and the TTF fonts brotli (checked with a GET; a HEAD is never compressed), assets `max-age=31536000, immutable`, HTML `no-cache`.

## 6. What was synced to TEST
Only the test buckets, with `aws s3`, no tofu, no container, no database: `kx-test-site-kiorly-marketing-...` (full build of `kiorex-account` at the pushed commit: HTML `no-cache`, assets immutable; CloudFront `E15BCBE1TTZP1L`, invalidation `I3AGFGUGHDK82C2FQ9O9EENVAG`) and **only `robots.txt`** into the marketplace, both admin, Kiorly Home, pharmacies and labs buckets, each with a `/robots.txt` invalidation. The meta tags added to those apps are in the pushed source and go live with the next normal deploy by the deploy session; I did not rebuild or sync those apps, so as not to race it. The marketing bucket sync also carries whatever else the pushed `kiorex-account` HEAD contained (Dental and Radiology entries); both are test-only and noindex.

## 7. Launch checklist

Order matters; items marked **[H]** are founder-only.
1. **[H]** Decide the final apex hosts (`kiorly.com`, `kiorex.com`) and `www` handling. Add 301 redirects: `www` to apex, `http` to `https` (CloudFront already redirects), the old `kiorly.link` only if it is ever confirmed. One canonical host per site; the registry and `SITE_CANONICAL_HOST`/`KIORLY_SITE_ORIGIN` must use it.
2. **[H]** Counsel and CMO sign-off on the Kiorly copy, the consent text, the plan wording, and the Arabic/English titles and FAQ of the marketplace templates. The playbook's rule stays: no eRx integration or legal validity claim, no medical claim.
3. Production build: `KIORLY_SITE_ENV=prod` with the production registry; confirm the built `ar/index.html` has `index,follow`, `sitemap.xml` exists, `robots.txt` has `Allow` and the sitemap URL. Run `node scripts/seo/validate-jsonld.mjs <dist>/ar/index.html <dist>/en/index.html`.
4. Tofu for the launch environment: `edge.noindex = false`, `indexable = true` on `kiorly.marketing` only (section 3), `tofu plan` and review that every other host keeps the noindex policy. **[H]** applies.
5. Marketplace SSR: `SITE_ENVIRONMENT=production`, canonical host, flag `growth.ssr_public_pages` for the market, CDN `site_enabled`, `SITE_CDN_PURGE_MODE=real` (distribution id and IAM role needed), slug bootstrap run, `GET /sitemap.xml` returns real URLs, `ssr-smoke.mjs --paths ...` green, Lighthouse re-run.
6. Run `scripts/seo/guard-noindex.mjs` and curl `robots.txt` and the `X-Robots-Tag` header of every production app host (admin, passport, app, pharmacies, labs, clinics, api): all must say noindex/Disallow. Only the two indexable hosts may differ.
7. **[H]** Google Search Console: add the two domain properties (DNS TXT at the registrars; DNS is edited only by the founder), submit `https://kiorly.com/sitemap.xml` and `https://kiorex.com/sitemap.xml`. **[H]** Bing Webmaster Tools: import from Search Console or verify by DNS, submit the same sitemaps. Optional: IndexNow after launch.
8. Rich Results Test and Schema Markup Validator on one URL per template (home, hub, doctor, clinic, Kiorly `/ar/`). Record the result here.
9. **[H]** Analytics: none is installed. When chosen, load it only after consent (the marketplace already has a consent island; the Kiorly site has no consent banner, so add one before any analytics script), no health data or patient identifiers in events, and keep the CSP `connect-src` and `script-src` allow-lists exact. Search Console and CrUX need no script.
10. Field data: after about 28 days of traffic read CrUX / Search Console Core Web Vitals (targets p75 mobile Egypt: LCP 2.5 s, INP 200 ms, CLS 0.1). Lab scores above are not a substitute.
11. Link hygiene: no `utm` or session parameters in internal links; the app store pages, the Kiorex footer and the Kiorly site link to each other with plain URLs (Organization `sameAs` is left out until real profile URLs exist).
12. Monitoring: Search Console coverage (indexed vs excluded), 404 and soft-404 report, Core Web Vitals report, the SEO automation checks in the growth module (thin content, parity, canonical, hreflang, orphan).

## 8. Honest limits and open items

- Lighthouse numbers are lab runs on one Mac with a local server; they say the page is light, not what Egyptian phones see. The marketplace SSR was not re-measured now.
- The structured data was checked against the schema.org vocabulary offline-style, not by Google's tools; eligibility for rich results is Google's decision (FAQ and software-application rich results are limited; the markup is for understanding, not a promise).
- The Kiorly site has two fonts as TTF (Arabic 226 KB raw, 89 KB brotli). They score 100 already; converting to WOFF2 would save roughly a third more but needs a font tool that is not installed here. Optional.
- The Kiorly site has one page per language. Separate product pages (Clinic, Pharmacy, Lab, Nurse) would give more search entry points; they are the content calendar below, written by hand, not generated.
- The Clinic web, ops, Pharmacy, Lab, Radiology and staff-app meta tags and Passport's header are in pushed source but not yet live on test; only `robots.txt` was uploaded. The live Clinic production stack was not changed.
- `edge.noindex` and per-host `indexable` are validated, never planned or applied; Huawei module is UNVERIFIED AT RUNTIME like the rest of that stack.
- Passport and the other API-served pages rely on the header as well as the new meta; the CDN edge for API hosts still uses the single `edge.noindex` value (in production it is `false`), so the **application-level** header in Passport is what protects it. The Kiorex API's other HTML responses (none known) are not covered by this change.
- Search Console, Bing, redirects and DNS were not touched.

## 9. Content calendar for hand-written pages (proposal)

All copy is hand-written, Arabic first, then English, reviewed by the CMO; anything about care, prescriptions, tests or imaging needs clinical and counsel review before publishing. Cadence: one page every two weeks after launch; each page gets its own title, description, FAQ (only if there are real questions) and internal links to the join form and to the related product.
1. Kiorly Clinic (what it does, standalone or connected, screens from the real app).
2. Kiorly Pharmacy.
3. Kiorly Lab.
4. Kiorly Nurse and home visits.
5. "Connecting to Kiorex": what changes for a clinic, what stays private, commission visibility (wording from counsel).
6. Security and privacy page (what is encrypted, roles, audit, consent), linking to the privacy policy.
7. Plans and pricing, only when real prices are set (then add `Offer` markup from the same source the page reads).
8. Moving from other software (migration checklist, no promised timing).
9. Radiology and Dental product pages when each leaves "coming soon".
10. Kiorex: how booking and fees work for patients (neutral, no clinical claims), how doctors join, how reviews are verified.
11. Egypt market pages: one honest page per specialty hub only once at least three live providers exist (the thin-page guard enforces this).
12. Glossary and guides (clinic operations, not medical advice), at most one a month.

## 10. Founder-only list

DNS and registrar edits (verification TXT records, apex delegation, redirects); Search Console and Bing accounts; approving `tofu apply` for the launch environment; the production API origin for the live plans and lead endpoints; analytics vendor choice and consent wording; counsel and CMO sign-off on regulated and marketing copy; real prices; deciding whether Clinic booking pages should become server-rendered public profiles; the image resizer (`SITE_IMAGE_CDN`) and CDN purge credentials.

## 11. Marketing-editable SEO settings (3 Dec 2026)

Summary in `../handbook/11_SEO_and_Growth.md`. Launch additions to the checklist in section 7:
- Set `SEO_SETTINGS_SIGNING_KEY` (32 or more characters) in the API secret bag of each environment, and the same value as `KIORLY_SEO_SETTINGS_KEY` in the Kiorly site build (a build-time secret, never committed). **[H]** creates the secret.
- Paste the Search Console, Bing and Yandex tokens in SEO settings > Verification (no deploy for the marketplace; the Kiorly site picks them up at its next build).
- Analytics ids: enter them only after the consent wording is signed off. The Kiorly site has no consent banner, so it emits no analytics at all even when ids are set.
- Redirects on the Kiorly site (a static bucket) are written to `dist/_seo/redirects.json` for the edge; a CloudFront function that applies them is still to be built. On the marketplace they are applied by the renderer.
- Not done: OpenAPI export regeneration for the new routes (needs a fresh install; ops calls them through `rawApi`), the edge function for Kiorly-site redirects, MedicalTest or ImagingTest markup and public templates for imaging and dental centres (no such public pages exist yet), the platform's own CI job for the SSR Lighthouse budgets (the script `apps/web/scripts/lighthouse-audit.mjs` and `lighthouserc.json` exist and need a seeded stack).
