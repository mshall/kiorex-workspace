# ADR-107: Kiorly Dental moves to its own repository, kiorly-dental

**Status: Accepted (4 Dec 2026).** Founder decision, relayed by the coordinator session: "yes separate the kiorly dental and keep all the platform repos as public". Supersedes clause 2 ("Phase 0 hosting") of ADR-095 and its extraction criteria. The rest of ADR-095 stands: Clinic stays the system of record, imaging goes through Radiology's contracts, dental lab work orders are not lab orders, `dental.*` flags default off, safety controls are never flags, KVF 1.2.0.

## Context

ADR-095 put the Kiorly Dental Engine (KDE), the Dental API and the Dental staff web inside `kiorly-radiology` for Phase 0, because KVF (`@kiorly/vertical-framework`) was not published and a second repository would have had to copy it. It listed the criteria for moving out. Two are now met: the founder wants Dental as its own product repository, and KVF can be packed as a versioned tarball.

What Dental used from the Radiology repository:

- **KVF** (`packages/vertical-framework`): state machine, errors, charting, plans, external work orders, manifest and conformance, inbox and outbox stores, ledger, online pay port, Passport staff sign-in, pay redirect allow-list. Imported as a package, never by path.
- **The Kiorly staff web design system**: `kiorly-ui.css`, `theme.js`, `passport-pkce.js` and the brand fonts, kept byte-identical in both web apps by a test.
- **Root tooling**: architecture fitness, contracts and pay-contract pins, checkout integrity, engine fitness, the private-stack E2E script, CI workflows.
- **Nothing else.** The Dental API and engine import no Radiology package. Imaging, scheduling, billing and the patient-app routes are Dental's own code, or are reached through Kiorex contracts (`@kiorex/contracts`, `@kiorex/pay-contract`) and shared engines (`@kiorex/engines`, `@kiorex/erx-core`), which are already versioned tarballs.

## Decision

1. **New repository `mshall/kiorly-dental`**, public per the founder. It was created from `kiorly-radiology` with `git filter-repo` on a fresh clone (never the shared checkout), keeping the history of `packages/dental-domain`, `apps/dental-api` and `apps/dental-web`. `kiorly-radiology` stays private.
2. **KVF is consumed as a thin, versioned dependency, not copied.** `kiorly-radiology` stays the owner of KVF. `npm run pack:kvf` there builds `kiorly-vertical-framework-<version>.tgz`. The tarball holds compiled JS and declarations, because Node does not strip types under `node_modules`. It also holds `web/`, with the shared design-system files taken from Radiology's web app. Dental vendors the tarball and pins it in both `packages/dental-domain` and `apps/dental-api`, the same way it pins `@kiorex/*`.
3. **The shared design system is served from the package.** Dental's repository has no copy of `kiorly-ui.css`, `theme.js`, `passport-pkce.js` or the fonts. The API's static handler serves them from `@kiorly/vertical-framework/web`, and the web image copies them from the installed package. A test fails if a copy reappears.
4. **No new shared package is extracted now.** Everything Dental shares already lives in KVF or a `@kiorex/*` package. Moving KVF to its own repository is a later, separate decision; packing it from `kiorly-radiology` is enough for one consumer.
5. **The repository stands alone.** It has:
   - its own workspace and lockfile;
   - typecheck, unit, architecture, integration (PostgreSQL) and browser tests, and the private-stack E2E;
   - CI: `ci.yml`, `checkout-integrity.yml`, `pay-compat.yml` and the weekly `security-scan.yml` from the Kiorly Pay WS4 workflow;
   - both Dockerfiles, a `.env.example` with names only, a README and AGENTS.md.

   No workflow deploys.
6. **Data does not move.** Dental already runs on its own database (the Dental API's `DATABASE_URL`, with its own migrations `001` to `011`). No table moves schema or database, so no data migration is needed. Migrations stay additive.
7. **kiorly-radiology drops the Dental code only after kiorly-dental is green**, and keeps its own suites green. Its cross-vertical registry test now checks Radiology alone; Dental checks itself against the KVF version it pins.

## Alternatives

- **Copy KVF into kiorly-dental.** Rejected: two drifting copies of the framework, which ADR-095 avoided on purpose.
- **Move KVF to its own repository now.** Deferred: it is a larger change to Radiology's layout for one consumer. The tarball gives the same versioned boundary.
- **Git submodule or a path dependency on kiorly-radiology.** Rejected: kiorly-radiology is private and kiorly-dental is public, so CI could not fetch it, and the repositories would not stand alone.
- **Keep Dental in kiorly-radiology.** Rejected by the founder's decision.

## Consequences

- A KVF change now takes these steps:
  1. Change it in `kiorly-radiology` and bump `packages/vertical-framework/package.json`.
  2. Run `npm run pack:kvf` and copy the tarball to `kiorly-dental/vendor/`.
  3. Update both pins and run Dental's suite.

  `test/pins.test.ts` in kiorly-dental fails if the installed KVF is not the pinned one.
- The design-system files change in Radiology and reach Dental only with a new KVF version. Until then the two apps may differ; this is intended.
- The cross-vertical event-name collision check no longer runs with both manifests in one process. Event names stay namespaced (`dental.*`, `radiology.*`), and each repository runs conformance on its own manifest.
- kiorly-dental is public, so its full history is public. Before the first push the history is scanned with gitleaks; secret-shaped strings in it are synthetic test fixtures only. No real credential, key or PHI is in the repository (AGENTS.md rule 4).
- Deployment, registries and links that named `kiorly-radiology/apps/dental-*` now name `kiorly-dental`.
