# Landing pages V3.0: file ownership for parallel sessions

One writer per path. Own worktree under `_wt/`, small PRs, merge on green CI, Clinic untouched.

| Session | Programme parts | Owns |
| --- | --- | --- |
| web-patient | Waves 3, 4 and patient side of 6 (parts 9 to 16) | `kiorly-marketplace` `apps/web`: public pages and routes, `components/landing/`, public strings, public SEO; later the apex switch (with the web lead) |
| web-business | Wave 5, business side of 6 and 7 (parts 17 to 37) | `kiorly-account` `apps/kiorly-site`: Kiorly naming and logo in copy, product pages, partner and agency pages, Tallyn dashboards, pricing and lead forms, its `premium.pin` |
| web-qualify | Wave 8, evidence for 9 | new e2e, accessibility, Arabic, performance and browser evidence; `_docs/marketing/landing-v3/` result files. Reports defects to the owner |
| web-lead | Waves 1, 2, 9 | `kiorly-premium-components`, `_marketing/`, `_brand/`, URL registry, `infra/`, deploy workflows |

Shared rules
- A new effect or option in a template module is requested from the web lead; consumers do not copy module source.
- In-code renaming (Kiorex to kx) belongs to the revenue-assurance session. Web sessions change public copy only.
- Mobile code and identifiers belong to the mobile sessions.
- Demo data is synthetic and labelled. No store links, prices or availability claims without a live source. Non-production stays noindex.
- Run web-patient and web-business first (separate repositories, no shared files); start web-qualify when their first PRs are on test.
