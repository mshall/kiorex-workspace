# Slice E, section 13: Kiorly naming migration (12 Dec 2026)

Evidence labels: BUILT (code and tests exist, run locally), LOCAL_VERIFIED (run, result observed), UNVERIFIED, GATED (needs an approval nobody has given). Nothing here renames anything in a product repository. No deploy, no DNS, no database, no infrastructure change was made.

## 1. What was built

| Item | Where | Label |
|---|---|---|
| Inventory and classifier over 14 repositories (git-tracked files at the default branch tip, `git grep`, case-insensitive) | `platform/naming/legacy-name-scan.mjs`, output `_docs/depth-master/E_LEGACY_NAME_INVENTORY.json` | LOCAL_VERIFIED |
| Name map: legacy to target, owner, readers, writers, approach, gate, rollback, proposed dated retirement plan | `platform/naming/name-map.json` | BUILT (plan, PROPOSED dates, no approval) |
| Regression gate: per repository and class ceilings that only shrink; audited, expiring exceptions | `platform/naming/ceilings.json`, `platform/naming/exceptions.json`, `platform/test/naming-regression.test.ts` | LOCAL_VERIFIED (17 tests, 0 skipped when all checkouts present; product checks skip, never pass, when a checkout is absent) |

## 2. Inventory (default-branch tips, 12 Dec 2026)

Hits are token occurrences, not files. Columns are classes (section 3). Totals across the 14 repositories: package 2,168; env 3,204; header 277; domain 1,386; db 719; flag or contract id 3,165; bundle id 11; infra name 938; code identifier 2,995; brand text 8,303; repo reference 13,575; doc 10,108; historical 2,932; lockfile 156; other 5,040.

Per repository (gated classes only; the full table including doc, repo-ref, historical, lockfile and other is in the JSON):

| repo | package | env | header | domain | db | flag/contract id | infra | code id | brand text |
|---|---|---|---|---|---|---|---|---|---|
| workspace | 698 | 486 | 11 | 287 | 3 | 836 | 290 | 261 | 2646 |
| marketplace (kiorex-platform) | 362 | 316 | 124 | 368 | 120 | 1347 | 315 | 300 | 1396 |
| clinic | 198 | 947 | 8 | 120 | 389 | 204 | 134 | 1385 | 1268 |
| pharmacy | 242 | 314 | 37 | 19 | 113 | 101 | 50 | 434 | 436 |
| lab | 195 | 474 | 17 | 24 | 64 | 51 | 51 | 366 | 343 |
| radiology | 163 | 142 | 3 | 1 | 23 | 44 | 0 | 63 | 261 |
| dental | 161 | 133 | 2 | 0 | 7 | 31 | 0 | 52 | 165 |
| account | 51 | 29 | 1 | 41 | 0 | 13 | 95 | 12 | 125 |
| business mobile (kiorly) | 0 | 12 | 0 | 8 | 0 | 6 | 0 | 9 | 7 |
| patient-identity | 4 | 13 | 0 | 0 | 0 | 0 | 1 | 2 | 10 |
| erx-core | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 5 |
| health-twin | 7 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| contracts | 56 | 337 | 70 | 515 | 0 | 527 | 1 | 106 | 1630 |
| pay-contract | 30 | 1 | 4 | 3 | 0 | 5 | 1 | 5 | 11 |

Findings that matter more than the counts:
- The package names in the prompt are all still live dependencies: `@kiorex/contracts` (179 hits in the marketplace alone), `engines`, `erx-core`, `patient-identity`, `pay-contract`, and also `health-twin`. No `@kiorly/*` alias exists for any of them yet.
- `kiorex.family_accounts` is a **feature flag key** in the contracts catalogue (18 hits in the marketplace, 8 in contracts), not a database object. `kiorex_platform_test` is a throwaway **CI database name** created and dropped inside the marketplace workflow (5 hits); renaming it has no data effect (name-map N20).
- Header names (`x-kiorex-market`, `X-Kiorex-Assist`, `x-kiorex-signature`) and `KIOREX_MARKETPLACE` style environment keys are wire or deployment contracts shared across repositories: they need dual-accept readers before any writer moves (N11, N12).
- The `db` class is mostly comments and names inside migration files (for example 71 hits of the word in SQL comments in the marketplace). Persisted identifiers are touched only by an approved additive migration (N21).
- SSM paths (`/kiorex/prod/...`), `kiorex-api` style resource names and `kiorex.com` hostnames are infrastructure and DNS: GATED (N30, N31).
- UNVERIFIED: runtime and deployed usage. The scan reads source. Whether any live caller still sends a legacy header, uses a legacy hostname or reads a legacy flag key needs the legacy-use log lines of section 5, which do not exist yet.

## 3. Classes

`package` (@kiorex/*), `env` (KIOREX_*), `header` (x-kiorex-*), `domain` (kiorex.com), `db` (tokens inside .sql and .prisma files, and kiorex_ names in schema or migration paths), `flag-or-contract-id` (kiorex.<key>), `bundle-id` (com.kiorex.*), `infra-name` (/kiorex/<env>/ paths and names under infra/ or .github/), `code-identifier` (KiorexLogo, kiorexPatientRef), `brand-text` (the word in copy), `repo-ref` (sibling folder and repository names), `doc` (prose files), `historical` (CHANGELOG, ADRs, dated reports, _legacy, _wt, _private), `lockfile`, `other`.

Gated classes: package, env, header, domain, db, flag-or-contract-id, bundle-id, infra-name, code-identifier, brand-text. Reported but never gated: doc, repo-ref, historical, lockfile, other. Reason: prose and folder names are not runtime dependencies, and historical records must keep their original name. The classifier is a heuristic: a token can land in `other` or `brand-text` when it is really something else. It is checked by a unit test for each class, and it errs toward reporting.

## 4. The CI regression check

`platform/test/naming-regression.test.ts` runs inside the existing `architecture` workflow (`platform/ci-test.sh` runs every test file). For each checked-out repository it counts gated hits per class and fails when a count exceeds `ceilings.json`.
- Ceilings only shrink. A migration PR lowers the ceilings in the same commit. Regenerate with `NAMING_REF=origin node platform/naming/legacy-name-scan.mjs ceilings <checkouts dir>` and review the diff: an increase is a regression, not a refresh.
- An exception is an entry in `exceptions.json` with `id, repo, class, extraHits, reason, owner, approvedBy, expires`. It raises one ceiling by `extraHits` until `expires` (at most 190 days out). An expired or incomplete exception fails the gate. There are none today.
- Not covered: `kiorex-pay-contract` and `kiorex-health-twin` are not in the `architecture.yml` clone list, so in CI their checks skip (visible as skipped, not passed). Adding them to the clone list changes a mandatory-repository gate and needs the read token to cover them: a founder action, not done here.
- Product repositories drift. If another change adds a legacy name to a product repository, the nightly `architecture` run reddens. That is the intended signal.

## 5. Migration method per class (one source of truth, readers before writers)

Full table: `platform/naming/name-map.json`. Pattern for every row: (1) add the new name beside the old one; (2) switch **readers** to accept both, with one resolver per product that returns a single canonical value and logs one structured line `legacy_<kind>_used` with the key name only (never a value, never personal data); (3) switch **writers** to emit the new name; (4) watch the legacy-use lines for the dated window; (5) retire the legacy reader and lower the ceiling.
- Packages: the contracts build publishes the same tarball under both names; consumers switch import paths one repository per PR with a codemod limited to that repository's imports. Gate: the private registry decision (E_COMPATIBILITY_AND_PROVENANCE section 6).
- Flags: the contracts catalogue gains an `aliases` list; stored per-org decisions are copied to the new key, never moved.
- Environment keys: a single `env()` helper per product reads `KIORLY_X`, falls back to `KIOREX_X`.
- Headers: servers accept and emit both for one cycle; signature verification accepts either header name.
- Database: additive only (new column or view, dual write behind a flag, backfill, switch readers, drop in a later approved migration). Never an in-place rename of a populated table. Requires a restore drill first (`platform/ops/product-restore-drill.sh`, results in `_docs/final-closure-2026-12-09/DISASTER_RECOVERY_RESULTS.json`).
- Infrastructure, queues, topics, DNS: prepared as change sets, applied only with approval (N30, N31). Nothing was prepared as executable commands in this pass; the name map states the approach and the gate.
- Rollback: the legacy reader stays until a row has been `NEW_ONLY` for one release cycle; rollback is a revert of the writer change, because readers accept both.

## 6. Not done, and why

- "Add compatible new names where safe": no `@kiorly/*` package alias was published, because that touches release artifacts consumed by six repositories and needs the registry decision. In `patient-identity` the new country configuration (PR kiorly-patient-identity#2) carries only new-style names and adds no legacy occurrence.
- Legacy-use observation: designed (section 5), not implemented in any product.
- A dated retirement plan exists in `name-map.json` as PROPOSED dates. No approval was given or implied.
- The unrelated reserved domain was not touched.
