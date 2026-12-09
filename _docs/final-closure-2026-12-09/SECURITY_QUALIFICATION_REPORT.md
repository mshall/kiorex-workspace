# Security qualification (independent, in progress)

Harness: `platform/qualification/security/` (`scan.sh`, `summarise.mjs`, repro scripts). Raw summary: `platform/qualification/results/security-scan.json`. Scans run on each repo's `origin/main` on 9 Dec 2026; matched values are never printed or stored.

## Dependency and supply chain (measured)
- `npm audit` (lockfile only): no high or critical advisory in any product API or web lockfile. **Critical:** `kiorex-platform/apps/mobile` (cross-spawn 7.0.x, Windows-only; fix available). **High:** workspace `docs/decks` (pptxgenjs/image-size, docs tooling). Moderate: platform root 18 (dev only; production audit 0), clinic `infra` 2.
- All lockfile entries from the npm registry carry an integrity hash; no git or non-registry sources.
- GitHub actions by tag instead of SHA: all uses in clinic, account, pharmacy, lab, radiology, dental, workspace; 14 of 47 in platform.

## Secrets (gitleaks 8.24.3, full history of origin/main)
Findings per repo are in the JSON. Triage of non-test files in the current tree: identifiers and message templates (false positives); platform dev defaults in `common/config.ts`/`security.ts` (published dev values, guarded in production except as below); two expired local-issuer JWTs in `platform/ops/results/api-load-*.json`. No cloud, PSP or private key found by this triage. **Test, fixture and e2e files were not individually reviewed**, nor history-only findings.

## Defects
| ID | Severity | Summary | Status |
|---|---|---|---|
| D-QUAL-02 | High (conditional) | Platform boots in production mode with partner webhook/client secrets on published defaults (reproduced) | OPEN; deployed env values UNVERIFIED |
| D-QUAL-03 | Low | Critical advisory in platform mobile lockfile | OPEN |
| D-QUAL-04 | Low | Expired JWTs committed in load results; docs tooling advisory | OPEN |
| D-QUAL-05 | Low | Actions not pinned to SHA | OPEN |

## Not yet done
Tenant, branch, object and function authorisation; session, MFA/step-up; file upload; webhook signature and replay; rate limits; audit integrity: pending product sessions' final SHAs. SAST (semgrep) not run: rules would have to be downloaded.
