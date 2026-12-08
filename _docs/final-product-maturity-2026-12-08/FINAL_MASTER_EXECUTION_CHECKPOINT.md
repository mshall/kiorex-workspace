# Final Product Maturity Programme v4.0 — Execution Checkpoint

**Updated:** 2026-12-08 (Wave 0 → Wave 1 in progress)  
**Authority:** Master Programme v4.0  
**Do not reset.** Resume from this file.

## Current position

| Field | Value |
|---|---|
| Wave | **1** (Critical integrity remediation) — Wave 0 artefacts captured |
| Workstream | WS01 CI remediation + WS02 EMPI next |
| Current requirement | Platform CI 48060416066 + Staff App audit 48051293317 |
| Deploy authorization | **No** — programme forbids unauthorized deploy / production flag flips |

## Wave 0 complete (this session)

- Repository baselines: `CURRENT_REPOSITORY_BASELINES.json` (all audit SHAs match tip).
- Prior programmes located under `_docs/` (`final-product-depth-2026-12-08`, `empi-2026-12-08`, `insurance-2026-12-08`, `surgical-care-2026-12-08`, `world-class-2026-12-08`, `final-closure-2026-12-07`, `risk-mitigation-2026-12-07`, `launch-final-2026-12-06`).
- CI failures revalidated against latest tip (not reset).
- Historical xp `222/222` recorded as non-qualifying for later commits.

## Wave 1 in progress — CI root causes (disposition)

### Platform `mshall/kiorex-platform` run 48060416066 (tip `91dcac97`)

| Failure | Root cause | Disposition |
|---|---|---|
| OpenAPI duplicate `DecideBody` / `PreviewBody` | Marketplace commission controller reused generic DTO class names | **FIXING** — rename to unique classes |
| `ops-role-matrix` | UI `/commissions` offered to ops/marketing while probe hit money `summary` (FORBIDDEN_ROLE) | **FIXING** — probe marketplace list; money stays finance |
| `internal-roles` drift | `pricing_publisher` in console table, missing from API `INTERNAL_ROLES` | **FIXING** — add role + allow lists; regenerate Docs |
| `site-plans` canChange ops=true | Service broadened canChange beyond SuperAdminOnly content routes | **FIXING** — canChange = super_admin only |
| `site-plans` lab ids `lite` | Catalog display ids are `basic`/`advanced` (alias to LITE/PRO prices) | **FIXING** — update int expectations |
| `plan-price-proposals` public `pro`/`lite` | Same catalog alias | **FIXING** — assert `advanced`/`basic` |
| commissions dunning `retried: 0` | `afterFailure` used attempt `createdAt` (wall clock) vs injected logical `now` | **FIXING** — use `scheduledFor` |

### Staff App `mshall/kiorly` run 48051293317 (tip `a034bfdb`)

| Failure | Root cause | Disposition |
|---|---|---|
| `npm audit --omit=dev` | `minimatch` 11.0.6–11.0.9 (GHSA-3924-r96c-gp9w) via Expo fingerprint / test-exclude; overrides pinned `^11.0.9` | **FIXING** — override to `^11.0.11`; local `npm audit --omit=dev` → 0 vulns |

## Next executable actions

1. Finish Platform CI fixes; run focused integration suites; push Platform `[skip ci]` only if founder later asks deploy — default push to green CI (no skip for this fix).
2. Push Staff App minimatch override.
3. E10 linking authorization + assurance lifecycle (`kiorex-patient-identity`).
4. Surgical authorization / reservation / finance.
5. Insurance ageing + remittance.

## Changed repositories this session (pending commit)

- `kiorex-platform` — CI remediation (local WIP)
- `kiorly` — minimatch override (local WIP)
- `kiorex-workspace` — programme folder docs (local WIP)

## External blockers (unchanged)

Gate D (live Pay), Gate F measured DR, Gate G legal/residency, insurance partner contracts, eKYC, real device certs — track only; do not invent approvals.


