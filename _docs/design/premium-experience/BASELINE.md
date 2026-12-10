# G0 baseline (captured 10 Dec 2026, about 21:30 Gulf time)

Lab capture of the **test** environment from one loaded machine (load average above 40), system Chrome, no throttling, anonymous, no form submitted. Not field Core Web Vitals. Reproduce: `capture.mjs` (header has the command). Numbers: `baseline/metrics.json` (60 captures: 10 pages x desktop/mobile x English-light, Arabic-light, English-dark browser settings).

## Deployment mapping

| Host | Repository | SHA at capture (last successful deploy run) |
| --- | --- | --- |
| test.kiorex.com | kiorex-platform `apps/web` | `e3d3aeb5` (= main) |
| test.kiorly.com, app.test.kiorly.com | kiorex-account `kiorly-site`, `kiorly-home` | `210320c8` (= main) |
| clinics.test.kiorly.com, d92iz83i79c05.cloudfront.net | clinics-management | `72964622`; a deploy of `3d784e7f` was running during the capture (mismatch recorded). The legacy host is the live pilot. |
| pharmacies.test.kiorly.com | kiorly-pharmacy | `90eabfa9` (main `dfaafb0` newer, CI running) |
| labs.test.kiorly.com | kiorly-lab | `0b3e4193` (main `e02bf6c` newer, CI running) |
| radiology.test.kiorly.com | kiorly-radiology | UNVERIFIED (deploy of `62cb446` running) |
| dental.test.kiorly.com | kiorly-dental | `d4f2948` (= main) |

## Public and sign-in pages

| Page | Lands on | KB transferred | LCP ms (median, lab) | CLS (max) | axe violations | Height, screens (desktop / mobile) |
| --- | --- | --- | --- | --- | --- | --- |
| kiorex-home | /ar | 632 | 676 | 0 | 0 | 10.9 / 17.7 |
| kiorex-signin | /ar/signin | 535 | 356 | 0.04 | 0 | 1.4 / 2 |
| kiorex-services | /ar/services | 548 | 648 | 0.062 | 0 | 1.9 / 3.4 |
| kiorly-site | /ar/ | 283 | 236 | 0 | 0 | 20.8 / 36.3 |
| kiorly-home-app | / | 177 | 376 | 0.916 | 0 | 1 / 1.3 |
| clinic-login | /login | 594 | 332 | 0.012 | 0 | 1 / 1 |
| pharmacy-signin | /login | 466 | 336 | 0.015 | 0 | 1 / 1 |
| lab-signin | /login | 399 | 648 | 0.001 | 0 | 1 / 1 |
| radiology-signin | /app/ | 352 | 404 | 0.004 | 0 | 1 / 1 |
| dental-signin | /app/ | 281 | 388 | 0.001 | 0 | 1 / 1 |

## What was and was not covered

- Route inventory: `routes.tsv`, 603 screens read from each product's `origin/main` source (`route-inventory.mjs`). A row is source evidence, not proof the screen is reachable or renders.
- Captured live: 10 anonymous pages. Every signed-in screen is **not captured**: this assignment has no approved credentials for the hosted test tenants. Authenticated evidence has to come from each repository's local synthetic fixtures.
- Interaction video, screen-reader pass, Safari, Firefox, real phones and task-success timing: not done.
- `ledger.tsv`: findings with status. `NOT_REVIEWED` means not yet reproduced (an extra status beside the prompt's five, so nothing is called confirmed without fresh evidence).
