# Radiology — Independent Review Evidence Pack

**Repo:** `mshall/kiorly-radiology` (PUBLIC as of 8 Dec 2026)  
**Inspected SHA:** `7c26e0ff1e688b23c62c1c12f5e621df84d857e8` (`7c26e0ff1e68`)  
**Tip subject:** docs(agents): push fast; GitHub Actions ci is the gate [skip ci]  
**Local path:** `/Users/shall/Documents/Peraonal/Work/kiorex-v2/kiorly-radiology`  
**Purpose:** Prior independent reviewer lacked direct access; this pack lists inspectable source facts. Evidence labels only — not L5 / CERTIFIED.

## Layout (source-verified)

| Path | Role |
|---|---|
| `apps/api` | HTTP API, migrations (40 migration files), marketplace-acquisition evaluate adapter |
| `apps/web` | Staff RIS UI |
| `packages/radiology-domain` | Domain model (~18 TS source files under `src`) |
| `packages/edge-gateway` | Device/edge gateway (~3 TS files) |
| `packages/interop-fhir` | FHIR interop (~1 TS files) |
| `packages/adapters` | External adapters |
| `packages/vertical-framework` | KVF **1.14.2** (shared; also consumed by Dental/Clinic) |

## Entry points for reviewers

- API composition: `apps/api/src/app.ts`, `apps/api/src/vertical.ts`, `apps/api/src/pacs-integration.ts`
- Acquisition evaluate-only: `apps/api/src/marketplace-acquisition/` (ADR-110, flag OFF)
- Domain package tests: `packages/radiology-domain/test/`
- Edge gateway tests: `packages/edge-gateway/test/`
- FHIR tests: `packages/interop-fhir/test/`

## Automated test surface (count only)

- Test files discovered (excluding node_modules): **122**
- Recommended commands (repo root): `npm test`; optional `KX_REQUIRE_BROWSER=1`, `KX_REQUIRE_ORTHANC=1`; `npm run e2e:stack`
- CI: GitHub Actions on `main`; Deploy to kx-test via Actions (axe dark AA may block auto-deploy — use `workflow_dispatch`)

## Qualification posture (do not upgrade without evidence)

| Claim | Status |
|---|---|
| Domain + KVF + Orthanc local harness | PROTOCOL_TESTED / FIXTURE_TESTED (see WC v2 audit) |
| Real PACS / modality certification | EXTERNALLY_BLOCKED / not claimed |
| Teleradiology | SCOPE_RECORDED; flag OFF; EG licence + liability gates |
| Embedded viewer CSP | Ops allowlist; R08 allowed by founder |
| Live Pay / acquisition invites | OFF / NO-GO |

## How to re-verify without mutating a dirty tree

```bash
git fetch origin
git archive origin/main | tar -x -C /tmp/rad-review
# or: platform/traceability/snapshot.mjs
```
