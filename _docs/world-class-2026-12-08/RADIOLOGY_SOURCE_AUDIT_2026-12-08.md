# Radiology local source audit — 8 Dec 2026

**Repo:** `kiorly-radiology` · **SHA:** `2fdca8fad8cd` · **Branch:** `main`  
**Pins:** engines `0.17.0` (bumping to `0.18.0` this session) · contracts `1.74.0` in apps/api · KVF vendored ~1.14.x  
**Evidence confidence:** HIGH for layout/pins; FIXTURE/PROTOCOL for clinical workflows; L5 NO-GO

## Layout

- `apps/api`, `apps/web`
- `packages/`: `radiology-domain`, `edge-gateway`, `adapters`, `interop-fhir`, `vertical-framework` (KVF source)

## Capability posture (revalidated against docs + tree)

| Area | Status | Notes |
|---|---|---|
| Referral → booking → exam → report → release | LOCAL_E2E_TESTED (private stack historical) | See `_docs/radiology/RAD_STATUS.md` |
| Safety screening / protocolling | FIXTURE_TESTED | Centre thresholds human-supplied |
| DICOM edge (C-ECHO/C-STORE/MWL) | PROTOCOL_TESTED vs Orthanc | `radiology.edge_gateway` launch-locked OFF |
| Prior studies / QIDO | FIXTURE / PROTOCOL_TESTED Orthanc | Archive down must not break priors |
| Credentialed signing | FIXTURE_TESTED | Passport alone ≠ verified credential |
| Critical findings | LOCAL_E2E_TESTED | Local first, hub optional |
| Referrer portal | FIXTURE_TESTED | Passport redirect human |
| Viewer embed | PARTIAL | Founder allowed; prod CSP ops |
| Teleradiology | SCOPE_RECORDED FD-R07 | OFF until counsel |
| Payments | OFF | Always-off until PSP/Gate D |
| KPIs / ledger export / inventory kits | FIXTURE_TESTED | — |

## Maturity (provisional, verified-only)

| Dimension | Level | Confidence |
|---|---|---|
| Domain feature depth | L3 | FIXTURE heavy |
| E2E workflows | L3–L4 private stack | Not live-enabled |
| Clinical safety / financial integrity | L3 | Credential fail-safe; Pay OFF |
| UX productivity | L3 | axe AA automated; human SR open |
| Integration | L2–L3 | Orthanc/ClamAV protocol; no vendor cert matrix |
| Reliability / offline | L2 | Edge OFF in prod path |
| Ops intelligence | L3 | TAT KPIs exist |
| Local market | L3 | AR/EN, EGP paths |

**Weighted estimate:** ~72/100 verified · evidence coverage incomplete for L4 claim across all Part IX items.

## P0/P1 safely executable (post-deploy session)

1. Device/registry health UI depth (connection last-success, mismatch queues) — P1  
2. Production CSP allowlists for embed — ops FA  
3. Credential verification wiring for Passport radiologists — P0 safety UX  
4. Vendor compatibility matrix per modality model — P1 external  

Do not claim full PACS/VNA/diagnostic viewer.
