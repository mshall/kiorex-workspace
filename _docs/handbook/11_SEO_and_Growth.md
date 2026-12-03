# SEO and growth

*Handbook 11 of 12. Status as of 1 Dec 2026. Deep documents: `../growth/SEO_PLAYBOOK.md`, `../rev23/KX-31_SEO_ASO_and_Organic_Growth_Strategy.md`, `../rev23/KX-27` to `KX-33` (Growth Engine), `kiorex-platform/Docs/SEO.md`.*

## Rule of the house

Only two surfaces may ever be indexed: the **Kiorly marketing site** (`kiorly.com`, `/ar/` and `/en/`) and the **Kiorex public marketplace pages** (`kiorex.com/{ar,en}/{cc}/...`). Everything else is `noindex` in three layers: HTTP header, robots meta, and `robots.txt` with `Disallow: /`: the patient app shell, ops consoles, Passport, Kiorly Home, Clinic, Pharmacy, Lab, Radiology, staff app, every API and every test host. No sitemap lists them. No page claims eRx is integrated or legally valid, and none shows prices, ratings or reviews unless real data exists.

```mermaid
flowchart TB
  subgraph Idx["May be indexed in production"]
    K["Kiorly marketing site<br/>kiorly.com /ar /en"]
    M["Marketplace public pages<br/>kiorex.com/ar/eg/..."]
  end
  subgraph No["Always noindex (header + meta + robots.txt)"]
    N1["Patient app shell, ops consoles"]
    N2["Passport, Kiorly Home"]
    N3["Clinic, Pharmacy, Lab, Radiology web"]
    N4["APIs, webhooks, every test or staging host"]
  end
  SW["Production switch per layer:<br/>site build env, SITE_ENVIRONMENT,<br/>CDN indexable flag, flag growth.ssr_public_pages"] --> Idx
```

Each layer fails closed on its own, so one wrong value cannot expose the test environment. `scripts/seo/guard-noindex.mjs` fails if an authenticated app loses its robots meta or `robots.txt` (all 8 apps OK on 1 Dec 2026).

## Marketing-editable SEO settings (3 Dec 2026)

Marketing changes SEO in the ops console, page **SEO settings** (`/seo`, both editions, EN/AR), without a deploy. Kiorex marketing (`marketing`) edits the marketplace, Kiorly marketing (`kiorly_marketing`) edits the Kiorly site, `ops_admin` reads both, `super_admin` does everything.

| Section | What Marketing sets | Approval |
|---|---|---|
| Titles and previews | title and description templates per page type (placeholders such as `{name}`, `{specialty}`, `{city}`), literal text for one page (`clinic:slug`), share images | live at once, versioned |
| Indexing | page type in search on/off, in sitemap on/off, noindex paths, canonical overrides (same site only), structured-data types on/off | live at once, versioned |
| Robots | extra `Disallow:` lines (production only) | **two people** |
| Redirects | 301 to a path on the same site, or 410 Gone (no external targets, chains or loops) | **two people** |
| Verification | Google, Bing, Yandex meta tokens | live at once, versioned |
| Analytics | GA4 or Tag Manager ids; load only after the visitor's analytics consent, production only; no advertising pixels | live at once, versioned |

Every save is a new version with a reason, kept forever, audited (`seo.settings.*`), and can be rolled back (the rollback is a new version). Settings can only **narrow**: test hosts stay noindex, and a page the thin-page guard or the quality gate keeps out stays out. Products read the settings through `GET /api/v1/public/seo-settings/{kiorex-marketplace|kiorly-site}` (60 s cache, HMAC signature `X-Kx-Seo-Signature` with `SEO_SETTINGS_SIGNING_KEY`): the marketplace renderer in process, the Kiorly site once at build (`KIORLY_SEO_SETTINGS_URL`, `KIORLY_SEO_SETTINGS_KEY`; pilot and prod refuse an unsigned answer). Any failure keeps the built-in values. Code: `kiorex-platform/apps/api/src/seo-settings`, `apps/ops/src/pages/SeoSettingsPage.tsx`, `kiorex-account/apps/kiorly-site/src/seo-settings.ts`, `apps/web/src/public/analytics.ts`.

CI: the kiorex-account job `seo` checks that a test build stays noindex, then runs the sitemap and hreflang validator (`scripts/seo/validate-sitemap.mjs`), structured data against the schema.org vocabulary with no review, rating, price or contact markup (`validate-jsonld.mjs`), and Lighthouse budgets (SEO and accessibility at least 95, best practices 90, performance 85, LCP 2.5 s, CLS 0.1, TBT 200 ms as the lab proxy for INP; mobile and desktop, both languages; best of two runs). The workspace keeps the same validators for live hosts.

## Measurements

Lab runs on one Mac with a local server (Lighthouse 13.6.0, simulated slow 4G): they say the page is light, not what Egyptian phones see.

| Page | Form | Performance | Accessibility | Best practices | SEO | LCP |
|---|---|---|---|---|---|---|
| Kiorly `/ar/` | mobile | 100 | 100 | 96 | 100 | 1.4 s |
| Kiorly `/ar/` | desktop | 100 | 100 | 96 | 100 | 0.49 s |
| Kiorly `/en/` | mobile | 100 | 100 | 96 | 100 | 1.16 s |
| Kiorly `/en/` | desktop | 100 | 100 | 96 | 100 | 0.43 s |
| Kiorly `/ar/`, 3 Dec rebuild (WOFF2 fonts, new sections) | mobile / desktop | 100 / 100 | 100 / 100 | 96 / 96 | 100 / 100 | 1.07 s / 0.35 s |
| Kiorly `/en/`, 3 Dec rebuild | mobile / desktop | 100 / 100 | 100 / 100 | 96 / 96 | 100 / 100 | 1.11 s / 0.33 s |

Best practices stays at 96 only because the local build points the join form's configuration request at a fake host (a console error); not verified against the real API.

Marketplace SSR was measured earlier (20 of 20 page and locale combinations scored 99 or 100 performance, LCP at most 692 ms on the slow-4G mobile profile) and was not re-measured in the latest pass. Structured data passes a schema.org vocabulary check (3 pages, 0 issues); it is not Google's Rich Results Test.

## Growth Engine in one picture

```mermaid
flowchart LR
  A["Attribution and referral"] --> B["Campaigns with approval<br/>and budget guardrails"]
  B --> C["Lifecycle messaging<br/>consent and send gate"]
  C --> D["Experiments<br/>with denylist"]
  D --> E["Analytics rollups<br/>k>=10 floors"]
  E --> A
  F["Provider marketing v2,<br/>provider credit v2, corporate programmes"] --> B
```

Privacy rules: k>=10 floors, no PHI in growth events, consent gating, closed action vocabularies, shadow-mode fraud scoring. Configuration uses maker-checker versions: a different super admin approves changes.

## Open items

Search Console, Bing, redirects and DNS were not touched. Product pages (Clinic, Pharmacy, Lab, Nurse) and the hand-written content calendar are proposals. `edge.noindex` and per-host `indexable` are validated, never planned or applied. The founder-only list is in `../growth/SEO_PLAYBOOK.md` section 10.
