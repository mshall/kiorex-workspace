# Maturity rubric v1.0.0 (frozen 9 Dec 2026, before any scoring)

Machine form: [`platform/qualification/rubric/rubric.v1.json`](../../platform/qualification/rubric/rubric.v1.json), capability list `capabilities.v1.json`, hashes `FROZEN.sha256`, scorer `score.mjs` (refuses to run if a frozen file changed). Owned by the independent qualification workstream; implementing sessions do not score themselves.

**Weights:** domain 20, workflow 15, safety and financial 15, UX 15, integration 10, reliability 10, automation 10, Egypt 5.

| Level | Meaning | Points share |
|---|---|---|
| L0 | Absent (types, mocks, docs or catalogue entries only) | 0 |
| L1 | Built: logic and persistence, unit/fixture evidence, not reachable end to end | 0.20 |
| L2 | Connected: authorised API and UI, real-database negative tests | 0.45 |
| L3 | Qualified locally: independent end-to-end run on the exact SHA, authz negatives, failure paths, AR/RTL | 0.70 |
| L4 | Deployed and verified, recovery measured | 0.85 |
| L5 | Proven in sustained real operation (not attainable from synthetic evidence) | 1.00 |

**Rules:** a dimension takes the lowest level true for all its safety items and at least 80% of the rest; an implementer's claim is not evidence; no evidence is L0 and is listed UNVERIFIED; fixtures cap integration at L3; an open critical defect (cross-tenant access, wrong patient match, money created or lost, safety bypass) blocks the release whatever the score. Verified maturity, evidence coverage and external readiness are reported separately.

**Verticals scored:** Clinic, Nurse, Pharmacy, Lab, Dental, Radiology, Surgical, Kiorex patient experience, Identity, Onboarding (329 capability items).
