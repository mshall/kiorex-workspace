# eRx Core — Independent Review Evidence Pack

**Repo:** `mshall/kiorex-erx-core` (**PRIVATE**)  
**Package:** `@kiorex/erx-core` **0.4.0**  
**Inspected SHA:** `5a36f7dbe3cab06d690c14fabd8c777e287620b9` (`5a36f7dbe3ca`)  
**Tip subject:** test(e16,safety-p0): lock the controlled-medicine rules: flag or schedule text blocks, unknown never overrides, no trust level or policy lifts CONTROLLED, parser refuses to configure it [skip ci]  
**Local path:** `/Users/shall/Documents/Peraonal/Work/kiorex-v2/kiorex-erx-core`  
**Purpose:** Source-level evidence for reviewers who cannot browse the private GitHub UI in isolation.

## Module inventory (source files)

```
src/canonical.ts src/index.ts src/lifecycle.ts src/safety.ts src/signer.ts src/signing.ts src/token.ts src/trust.ts src/validity.ts 
```

| Module | Responsibility (from filenames + package role) |
|---|---|
| `lifecycle.ts` | Prescription lifecycle transitions |
| `signing.ts` / `signer.ts` | Attestation / signing primitives (HMAC attestation ≠ legal national signature) |
| `trust.ts` | Trust enforcement hooks |
| `safety.ts` | Safety checks including controlled-drug posture |
| `validity.ts` | Validity windows |
| `canonical.ts` | Canonicalization for signatures |
| `token.ts` | Token helpers |
| `index.ts` | Public exports |

## Test evidence (this session)

Command: `npm test` (vitest) at SHA `5a36f7dbe3ca`  
Result: **3 files, 54 tests, all passed** (2026-12-08 local run).

Test paths:

- `test/core.test.ts`
- `test/signing.test.ts`
- `test/controlled-p0.test.ts`

## Standing safety rules (do not weaken)

- Never claim national eRx integration or legal validity without written confirmation.
- Controlled-drug eRx stays blocked without regulator drug list / catalogue schedule evidence.
- No AI auto-signing or auto-prescribing.
- Consumers vendor tarball; Clinic/Pharmacy are primary integrators.

## Reviewer checklist

1. Read `README.md` + `AGENTS.md` in repo.  
2. Inspect `src/safety.ts` controlled-drug path.  
3. Re-run `npm test` and record SHA.  
4. Trace import sites via `platform/traceability/engine-product-map.json` (E16).  
5. Confirm launch-locked flags for eRx trust remain OFF in product catalogues until gates pass.
