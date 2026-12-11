# Residual risks (both programmes)

11 Dec 2026. Security findings are not recorded in this public repository.

| # | Risk | Level | Mitigation or condition |
|---|---|---|---|
| R1 | Behaviour behind the launch flags has not been exercised on any deployed environment | High | run the scenarios on kx-test before any pilot |
| R2 | New signed-in screens have no independent browser, Arabic RTL or accessibility pass on a deployed system | High | UX qualification before real users |
| R3 | Cross-product booking conflicts are only known for connected channels; unconnected channels can double-book | High | do not promise real-time cross-product availability |
| R4 | A given-name typo with no national ID can still miss a true duplicate patient (10 of 400 typo cases at 1,000,000 identities, was 17) | Medium | human duplicate review; matcher follow-up |
| R5 | Performance measured on one overloaded laptop with the API in the test process | Medium | load test on a production-like environment |
| R6 | Surgical, travel and identity events are recorded but not delivered to any consumer | Medium | publish consumer contracts before relying on propagation |
| R7 | Leakage detection depends on partner statements and reports; off-platform activity is invisible | Medium | agreements with reporting duties |
| R8 | Provider and organisation records are synthetic; real data quality is unknown | Medium | dry run on a copy of real data after approval |
| R9 | Crash tests inject a database failure, not a killed process or lost node | Medium | failure drill on a deployed environment |
| R10 | No deployment rollback drill was run | Medium | drill on kx-test |
| R11 | Several repositories are public, including this one | Medium | keep findings and programme text private |
