# Premium Visual Experience and Conversion programme (started 10 Dec 2026)

Incremental visual/UX assignment over the existing platform. Status words are the workspace vocabulary
(BUILT, FIXTURE_TESTED, DEPLOYED, UNVERIFIED, BLOCKED...). Nothing in this folder means "done" without evidence.

- `requirements.tsv`: every requirement of the founder's master prompt, with the prompt line numbers, gate, priority and one accountable owner.
- `status-<owner>.tsv`: each owner reports only in their own file (`id`, `status`, `evidence`, `note`).
- `REPORT.md` (start here), `SCORECARD.md`, `BASELINE.md`, `ledger.tsv`, `routes.tsv`, `OPERATIONAL_REVIEW.md`, `rights/`.
- `capture.mjs` and `acceptance.mjs`: repeat the before measurements.
- `check-coverage.mjs <path to the private prompt>`: fails if a prompt line has no requirement or a status names an unknown id.

## Owners

| Owner | Scope | Gates |
| --- | --- | --- |
| landing | Public sites and six product pages, surgery/AI/Twin public parts, shared marketing and motion runtime, AI presentation layer, public SEO | G2, G3 |
| cards | Tokens, density, components, icons, shell, top bar, dashboard engine, grids and forms, authenticated route modernisation | G1, G4 |
| ops | Baseline and ledger, rights and provenance, specialist workspaces and journeys, measurement, test matrix, scorecard, final report | G0, G5, G6, G7 |

## Shared contracts

1. **One owner per shared source.** cards owns `_brand/tokens`, `_brand/cards`, `_brand/icons`; landing owns `_marketing`. Others ask the owner for a change. Consumers are regenerated with the vendor scripts, never hand edited.
2. **Colour and type** come from the shared tokens; primary light `#3730A3`. No raw brand hex in new code.
3. **Private engine** (`@kiorex/health-twin`) and its assets are consumed through the existing authorised builds only; never copied into a public repository.
4. **Templates.** No licence text has been found. Until `LICENSE_MANIFEST` records permission: no template source, shader, image, font or screenshot of a template in any public repository, build or public artifact. Write independent implementations; do not transcribe vendor code.
5. **Evidence** in public repositories shows only our own screens with synthetic data: no personal data, purchase data or unfixed security detail.
6. **Flags** are not changed. Nothing is sent, charged or filed. Synthetic tenants only.
7. **Branches** `px/<area>` in own worktrees; fetch and rebase; no force push. Platform and account `main` merge only when CI is green (that deploys the test environment). Clinic changes are PRs against `main` and `kiorex`; the coordinator merges.
8. **Heavy runs** (full test suites, Playwright matrices, Lighthouse) one at a time on the shared machine: `mkdir <notes>/heavy.lock` before, `rmdir` after; wait if it exists.
9. **Ledger.** Findings go to `ledger.tsv` (ops). Owners add rows for their own areas through their status note or a PR; routes are never removed to raise coverage.

Template usage per session: `rights/USAGE.md`. Rights: `rights/RIGHTS.md` (FOUNDER_ATTESTED).
