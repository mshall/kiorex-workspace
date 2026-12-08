# EMPI / Universal Patient ID / Registration — EXECUTION_CHECKPOINT

**Date:** 2026-12-08  
**Programme folder:** `_docs/empi-2026-12-08/`  
**Canonical ownership:** E10 `@kiorex/patient-identity` (ADR-097) — **no new logical engine**  
**Enablement:** **NO-GO** (flags OFF; no live eKYC; no production mass-merge; Dr Ahmed Shall data untouched)

## Wave status

| Wave | Status | Evidence |
|------|--------|----------|
| 0 Discovery | **DONE** | Audit + naming reconciliation + baselines |
| 1 Canonical identity foundation | **FIXTURE_TESTED** | patient-identity **0.2.0** `38ee0c2`: KUPID, IA0–IA4, linking gates, modes A–G, dental/nurse; vitest **243/243** |
| 2 Shared patient registration | **PARTIAL** | Field catalogue + policy matrix JSON; product UI kit pending |
| 3 Intelligent matching | **REUSE** (mature) | Existing matcher + Arabic + bench; `resolution.ts` gates |
| 4 Digital Health ID | **REUSE** (platform Passport) | `kxhp1` + `kxpr_`; enablement NO-GO |
| 5 Identity ops / migration | PLANNED | Types ready; Ops UI / runbook pending |
| 6 Ecosystem integration | **IN_PROGRESS** | Clinic vendored; other verticals pin bump this session |
| 7 Qualification | PLANNED | Mandatory scenario matrix |
| 8 Launch integration | PLANNED | Fold into Final Product Depth / Final Closure |

## Naming reconciliation (locked for this programme)

| Concept | Canonical identifier | Notes |
|---------|----------------------|-------|
| Master patient identity | **KUPID** `kupid_…` | Internal EMPI domain; opaque CSPRNG |
| Authenticated account | Passport `sub` | Not a patient master id |
| Dependant person | `Dependant.id` under guardian | Separate clinical identity when treated |
| Provider-scoped Passport pseudonym | `kiorexPatientRef` `kxpr_…` | HMAC(sub+dependant+org+product) |
| Provider-scoped KUPID pseudonym | `kxpl_…` | HMAC(kupid+org+product); for non-Passport local EMPI links |
| Local clinical record | Product MRN / local patient id | Remains SoR inside each vertical |

## Shipped tips (update after push)

| Repo | Tip / version |
|------|----------------|
| `kiorex-patient-identity` | **0.2.0** `38ee0c2` |
| Workspace docs | `_docs/empi-2026-12-08/` |
| Clinic | main `6486d0db` / kiorex `09921959` `[skip ci]` |
| Platform | `7acac10b` (patient-identity 0.2.0) |
| Dental / Pharmacy / Lab / Radiology | `f41fcc9` / `a532d26` / `fe4e702` / `c7f3b28` |

## Non-negotiables (enforced in code where possible)

- Phone is **not** a unique patient identifier; shared household phones supported.
- Probabilistic match **cannot** authorize provider-patient link or clinical access (`evaluateLinkingAuthorization`).
- OTP ≠ legal identity (IA2 max from contact alone).
- Standalone local registration must work without central identity.
- No government / eKYC adapters live until founder + legal qualification.
- No modification of live Dr Ahmed Shall patient rows from this programme.

## Next actions

1. Finish Wave 0 audit artefacts after explore agents return.
2. Push `@kiorex/patient-identity` 0.2.0; vendor into Clinic `[skip ci]` + other verticals.
3. Shared field catalogue + registration policy matrix JSON.
4. Wire registration modes into Clinic registration services.
5. Identity Resolution Center scaffold in platform Ops (flag OFF).
