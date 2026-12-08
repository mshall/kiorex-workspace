# Surgical residual risk register

| ID | Risk | Severity | Mitigation | Status |
|----|------|----------|------------|--------|
| SR-01 | Illegal referral/commission models | High | Founder SF-04 + counsel | OPEN |
| SR-02 | Misleading “verified” badges | High | Provenance enums; no self-certify | PARTIAL (engine) |
| SR-03 | Live travel API without contract | High | Mode ladder; production blocked in engine | MITIGATED in code |
| SR-04 | PHI leak to hotels/transport | High | Document ACL + payload minimizer | FIXTURE_TESTED |
| SR-05 | Payment bypasses clinical gate | Critical | readiness + journey asserts | FIXTURE_TESTED |
| SR-06 | International PHI / residency | High | Existing residency gate | OPEN |
| SR-07 | Incomplete E2E of 70 journeys | High | Expand harness Wave 7 | OPEN |
| SR-08 | Partner portals shallow | Medium | Wave 4–6 + portal scaffolds | MITIGATED (BUILT OFF; enablement still NO-GO) |
| SR-09 | Clinic Operation dual-write confusion | Medium | Explicit SoR docs; link via externalRef later | WATCH |
| SR-10 | Feature freeze prematurely claimed | Medium | Checkpoint honesty | WATCH |
