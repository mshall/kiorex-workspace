# Strategic Risk Mitigation Program (7 Dec 2026)

**Source prompt:** `Kiorex_Kiorly_Strategic_Risk_Mitigation_Master_Prompt.md` v1.0  
**Companion:** Final Product Launch Master Prompt (`_docs/launch-final-2026-12-06/`) — reuse, do not contradict.  
**Founder decisions:** `_docs/founder-approvals/DECISIONS.json` (88 approve / 21 undecided; flags stay OFF where prerequisites open).

## Hard stops (this program)

- No deploy, no deployment-triggering Clinic `main` push without `[skip ci]`.
- No live Pay, WhatsApp, patient invites, DICOM/eRx, cloud provisioning, or Dr Ahmed Shall data mutation.
- No Gate G / compliance certificate from engineering alone.
- Feature flags never disable authz, consent, or audit.

## Status vocabulary

`VERIFIED` · `IMPLEMENTED-UNVERIFIED` · `PARTIAL` · `MISSING` · `EXTERNAL-BLOCKED` · `NOT-APPLICABLE`

Evidence labels for product claims: `BUILT` · `FIXTURE_TESTED` · `LOCAL_E2E_TESTED` · `DEPLOYED` · `ENABLED` · `UNVERIFIED` · `BLOCKED`

## Artifacts

| # | File | Purpose |
|---|---|---|
| 1 | `EXECUTIVE_RISK_MITIGATION_REPORT.md` | R01–R12 before/after, residual, owners |
| 2 | `GAP_TRACEABILITY_MATRIX.md` | Control → repo/path → status → test |
| 3 | `READINESS_SCORECARDS.md` | Per vertical + Kiorex |
| 4 | `VERTICAL_CAPABILITY_MANIFESTS.json` | Modes, engines, flags, owners |
| 5 | `PROVIDER_SWITCHING_AND_FIRST_VALUE.md` | Specs + evidence |
| 6 | `UNIT_ECONOMICS_AND_FINOPS.md` | Formulas, assumptions, redaction |
| 7 | `SECURITY_PRIVACY_CLINICAL_AI_MATRIX.md` | Controls + Gate F/G |
| 8 | `COUNTRY_PACK_ARCHITECTURE.md` | Global core + EG/SA/AE/EU roadmap |
| 9 | `OPS_RACI_AND_RUNBOOKS.md` | Roles, runbooks, staffing gaps |
| 10 | `PILOT_RELEASE_MANIFEST.md` | SHAs, flags, GO/NO-GO |
| 11 | `EXTERNAL_DECISION_LIST.md` | Founder/counsel/clinical/PSP |
| 12 | `EXECUTION_CHECKPOINT.md` | Living resume point |

## Waves

| Wave | Status |
|---|---|
| 0 Discovery & traceability | **DONE** |
| 1 Non-negotiable safeguards | **DONE** (local only; flags OFF) |
| 2 Adoption & monetization | **PARTIAL** (specs + fixtures; no live enablement) |
| 3 Operationalization | **DOCS DONE** (staffing EXTERNAL) |
| 4 Consolidated release decision | **Manifest DONE — NO-GO enablement** |

Resume from `EXECUTION_CHECKPOINT.md`.
