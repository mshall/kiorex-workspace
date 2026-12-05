# Pay security scan findings — 5 December 2026

Closes the agent-fixable items called out in [`PAY_FINAL_STATUS_REPORT.md`](PAY_FINAL_STATUS_REPORT.md) §2.3 / §2.4 and the WS4 first-run triage in [`PAY_PROGRAMME_TRACKER.md`](PAY_PROGRAMME_TRACKER.md).

## Fixed

| Finding | Where | Commit | Test evidence |
|---|---|---|---|
| `cross-spawn` 7.0.6 → 7.1.2 | kiorex-platform, Clinic, Pharmacy, Lab (`package.json` overrides + lockfiles) | platform `0ca27311`; Clinic `70e436b0`; Pharmacy `50122ba`; Lab `bcaad63` | `npm audit --audit-level=high` exit 0 (critical cleared) |
| AES-GCM `authTagLength: 16` | Radiology `secrets.ts`, `queue.ts`, `kiorex-connect.ts` | `539f143` | secret-store test 1/1; edge-gateway 7/7; truncated blob/record refused |
| `sslmode=no-verify` refused in production-class | Platform `client-factory.ts` + `docker-entrypoint.mjs` | `0ca27311` | `client-factory.unit.spec.ts` 11/11 |

## Still open

- ~~Reviewed **gitleaks baseline**~~ **CLOSED 5 Dec evening:** baselines committed (platform PR; Pharmacy/Lab/Radiology/Clinic/workspace) + workflow `--baseline-path`. Local verify: 0 new leaks.
- Semgrep false positives (CORS allow-lists, Clinic dummy bcrypt, tofu placeholders) — no code change.
- Wire scans into kiorex-account, kiorly, kiorex-contracts, kiorex-erx-core (follow-up).
- Remaining npm moderate/low (`minimatch` via `@nestjs/cli`) below the workflow `--audit-level=high` gate.

## Rules kept

- No real PSP or product payment flags enabled.
- Secrets remain references only.
