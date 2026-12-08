# Residual product risk register — World-Class v2

**Date:** 2026-12-08

| ID | Risk | Severity | Mitigation / status |
|---|---|---|---|
| R-WC-01 | Full Waves 1–8 not complete in one session | HIGH (scope) | Scorecards CONDITIONAL; continue programme |
| R-WC-02 | FI Control Centers not wired in product UIs | HIGH | engines 0.18.0 only; FI release NO-GO |
| R-WC-03 | Lab message dedupe / device control center shallow | HIGH | Documented P0; not blocking code deploy |
| R-WC-04 | Real analyzers / PACS vendors uncertified | HIGH | Flags OFF; PROTOCOL/FIXTURE only |
| R-WC-05 | Launch-locked flags must stay OFF | CRITICAL | Final Closure freeze honored |
| R-WC-06 | Live Clinic deploy touches pilot org | HIGH | Incremental seed only; no PHI wipe |
| R-WC-07 | Rad/Dental/Account auto-Deploy axe debt | MEDIUM | Use workflow_dispatch |
| R-WC-08 | Platform main may lag open PRs #14/#16 | MEDIUM | Deploy tip after merge/CI |
| R-WC-09 | xp full harness not re-run this session | MEDIUM | Last continuous run 222/222 LOCAL_E2E_TESTED |
| R-WC-10 | Electronic insurance / live Pay | CRITICAL | External NO-GO unchanged |
