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

## Measurements

Lab runs on one Mac with a local server (Lighthouse 13.6.0, simulated slow 4G): they say the page is light, not what Egyptian phones see.

| Page | Form | Performance | Accessibility | Best practices | SEO | LCP |
|---|---|---|---|---|---|---|
| Kiorly `/ar/` | mobile | 100 | 100 | 96 | 100 | 1.4 s |
| Kiorly `/ar/` | desktop | 100 | 100 | 96 | 100 | 0.49 s |
| Kiorly `/en/` | mobile | 100 | 100 | 96 | 100 | 1.16 s |
| Kiorly `/en/` | desktop | 100 | 100 | 96 | 100 | 0.43 s |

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
