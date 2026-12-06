# WS01 — Repository & service mapping (Wave A)

Authoritative live tip may move; reconcile with `BASELINE_SNAPSHOT.md` and `git fetch`.

## Active products

| ID | Repo | Owner purpose | DB | Primary test | Deploy |
|---|---|---|---|---|---|
| clinic | `mshall/clinics-management` | Clinic + Nurse edition SaaS | Clinic RDS/Postgres | `npm run ci:test` / unit+int | AWS App Runner on `main` (no `[skip ci]`) |
| platform | `mshall/kiorex-platform` | Marketplace, Pay, growth, ops, MessagingHub | Platform DB | `npm test` | kx-test images via CI |
| account | `mshall/kiorex-account` | Passport IdP + Kiorly Home + site | Account DB | `npm test`; Home Playwright | Passport image + Home S3 sync |
| pharmacy | `mshall/kiorly-pharmacy` | Pharmacy SaaS | Pharmacy DB | `npm test` | kx-test |
| lab | `mshall/kiorly-lab` | Lab SaaS | Lab DB | `npm test` | kx-test |
| radiology | `mshall/kiorly-radiology` | Radiology + **KVF pack owner** | Radiology DB | `npm test` / e2e:stack | kx-test (private) |
| dental | `mshall/kiorly-dental` | Dental SaaS (ADR-107 split) | Dental DB | `npm test` / e2e:stack | kx-test |
| staff | `mshall/kiorly` | Staff mobile Expo | — | jest / typecheck | stores UNVERIFIED |
| workspace | `mshall/kiorex-workspace` | Docs, engines source, registries, e2e harness | — | `cd platform && npm test` | docs only |

## Shared packages

| Package | Source | Consumers |
|---|---|---|
| `@kiorex/engines` | `kiorex-v2/platform/engines` → `kiorex-engines` pack | Clinic, Pharmacy, Lab, Platform, … |
| `@kiorex/contracts` | `kiorex-contracts` | All products |
| `@kiorex/patient-identity` | `kiorex-patient-identity` | Clinic, Pharmacy, Lab, Rad, Dental |
| `@kiorex/pay-contract` | `kiorex-pay-contract` | Platform + product pay clients |
| `@kiorex/erx-core` | `kiorex-erx-core` (private) | Clinic, Pharmacy, Dental (vendor) |
| `@kiorly/vertical-framework` | Packaged from Radiology | Radiology, Dental, Clinic (older pin) |

## Dependency rules (must not regress)

- No cross-product DB reads; no importing another product’s `src/`.
- Events via contracts + outbox/inbox; MessagingHub sole sender (ADR-101).
- Nurse = Clinic `Organization.edition`, not a seventh repo.
- Dental ≠ Radiology clone; share KVF only.

## Retired / noise

- `_legacy/`, worktrees `_wt/`, `kiorex-*-wire` copies: not release targets.
- Empty/doc-only Drive maps: reconcile as UNVERIFIED until inspected.

## Gate G-ARCH (Wave A)

**PARTIAL:** ownership table above matches handoff + manifests. Lockfile pin drift (Clinic KVF 1.10 vs Rad/Dental 1.14) recorded as **FIX** (align when Clinic next vendors KVF). No evidence of shared production DB across products.
