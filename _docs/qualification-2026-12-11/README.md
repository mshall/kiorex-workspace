# Qualification: Surgical Care & Medical Tourism 2.0 and Universal Identity 1.0

11 Dec 2026, final re-run. All data synthetic, flags OFF, no production change. This replaces the first-round figures.

## Verdict

- **No capability is GO.** Surgical: 20 conditional, 12 no-go. Identity: 21 conditional, 6 no-go. "Conditional" means local and kx-test use with synthetic data only.
- **Real patients, real partners, restricted production and commercial launch: NO-GO.**
- Evidence level is FIXTURE_TESTED. Code is on kx-test with the flags off; its behaviour there is **UNVERIFIED**.
- Maturity: nothing reaches L4; no weighted score is claimed.

## Tests (one developer laptop, local PostgreSQL)

| Run | Passed | Failed | Skipped |
|---|---|---|---|
| Whole platform integration suite | 2298 | 0 | 4 |
| Added coordination, consolidation and review scenarios | 9 | 0 | 0 |
| Synthetic revenue simulation and scale measurement | 2 | 0 | 0 |
| Account workspace suites | 19 | 0 | 0 |
| Patient web unit tests | 559 | 0 | 2 |

Commits: [test counts](TEST_RUN_COUNTS.json).

| Mandatory scenarios | Pass | Pass (part only) | Fail | Not run |
|---|---|---|---|---|
| Surgical (145) | 119 | 13 | 0 | 13 |
| Identity (140) | 109 | 22 | 0 | 9 |

Every scenario has a result and a reason where not run: [surgical](../surgical-medical-tourism-v2/COMPLETE_SURGICAL_V2_E2E_RESULTS.json), [identity](../universal-identity-v1/COMPLETE_UNIVERSAL_IDENTITY_E2E_RESULTS.json).

## Defects found

| ID | What | State |
|---|---|---|
| D-QUAL-06 | Completion evidence could be saved without its audit record (S-131) | fixed and passing |
| D-QUAL-07 | A patient could not reject a quotation (S-015) | fixed and passing |
| D-QUAL-08 | No agency coordination of the six products, no product entitlement revoke | built; Lab, Pharmacy and Radiology have no client yet |
| D-QUAL-10 | No personal, facility or branch choice | built; branch switching not checked in a deployed browser |
| D-QUAL-12 | Identifier lookup took 33 s with 13% errors at 100,000 practitioners | fixed and re-measured |
| S-125 | A repeated quotation accept reported success with no case | fixed and passing |
| D-QUAL-01 | Matcher missed given-name typos | improved: 17 to 10 of 400 missed at 1,000,000 identities (library unchanged since measured) |

## Still not covered

Surgeon portal screens; real external calendar connectors; telemedicine earnings; intercompany consolidation; a live AI advisor; event delivery to consumers; multi-region residency; a test of the surgical fee checkout; a direct agency payment test.

## Measured results

**Revenue assurance simulation** (20 surgeons, 10 hospitals and branches, 10 agencies, 1,000 patients, 500 domestic and 500 travel cases): precision 1.00; recall 0.968 over cases the platform could observe (184 of 190). The 6 misses are invoice differences at the two hospitals that sent no statement. 30 further off-platform cases leave no trace and cannot be detected. Fee calculation 240/240, attribution 480/480, duplicate statement imports refused 8/8, nothing raised twice on a second scan. Estimated exposure EGP 3,657.50; confirmed recovery 0 (no bulk investigation was run). [Details](../surgical-medical-tourism-v2/REVENUE_ASSURANCE_SIMULATION_RESULTS.json).

**Identity scale** (100,000 practitioners, 100,000 workforce, 10,000 organisations, 25,000 facilities, 200,000 relationships), 20 concurrent: identifier lookup P50 54.4 ms, P99 80.1 ms; highest P99 of any measured operation 268.7 ms; no errors in identifier lookup. Backup restored with identical counts (dump 1.007 s, restore 6.158 s). [Details](PERFORMANCE_AND_CONCURRENCY_RESULTS.json).

**Patient matching:** no wrong person was auto-verified at 10,000 or 1,000,000 identities. [Details](IDENTITY_MATCHING_EVALUATION.json). This is not a practitioner or organisation matching evaluation.

## The programme questions

| Question | Answer (fixtures only) |
|---|---|
| What existed and was reused? | Surgical care V1, patient identity, Passport, Pay ledger, shared engines. No new engine, ledger or vertical. |
| What is new? | Provider, organisation, facility, branch and workforce registry; relationships and contextual authorization; professional calendar, home and profiles; medical travel and agencies; revenue assurance. |
| One canonical identity for practitioner, organisation, facility? | Yes inside the platform. Products have resolver clients; none has run against a live registry with keys. |
| One doctor across clinics, hospitals and agencies; one hospital, many doctors? | Yes. |
| Practitioner as patient without exposure? | Yes in the tested routes. |
| Privileges per procedure and branch; revocation blocks new bookings? | Yes in surgical care. Other products do not consult them. |
| Can several agencies offer the same surgeon and hospital; agencies independent and isolated? | Yes. |
| Does the platform contract hotels or transport? | No. Every package names a responsible agency. |
| Domestic and international journeys operational? | Neither is operational for real use. Both are fixture-tested. |
| Attribution durable and fees from approved agreements only? Existing patients excluded? | Yes. Legal approval references in tests are synthetic. |
| Duplicate financial posting prevented? | Yes under concurrency tests. |
| Calendar conflicts prevented, free/busy private? | For connected channels only. |
| Are all CI checks green? | Main branches were still receiving merges; see GitHub Actions for each commit in the manifest. |
| What is deployed? | kx-test only, flags off. See [deployment evidence](FINAL_DEPLOYMENT_EVIDENCE.json). The Clinic live pilot was not touched by this qualification. |
| Launch-locked | all new surgical, travel, identity and professional flags |
| Approvals and founder actions | [dependencies](EXTERNAL_DEPENDENCIES_AND_APPROVALS.md) |

## Not qualified in this pass

Independent browser, Arabic RTL and accessibility checks of the signed-in surgical and identity screens (implementers ran some of their own); independent penetration test; deployed regression; deployment rollback; event propagation; multi-node behaviour; competitive benchmark; pilot operating model. Security results are limited to the authorization, isolation and step-up tests inside the suites above; findings are not published here.

## Evidence map

| Programme deliverable | Where |
|---|---|
| Checkpoint, requirement registry | `../surgical-medical-tourism-v2/`, `../universal-identity-v1/` |
| E2E results, GO/NO-GO matrices | same folders |
| Domain, marketplace, agency, portal, calendar, workspace, finance and governance qualifications | the scenario results, by scenario id (one file per programme instead of one per topic) |
| Simulation, performance, concurrency, matching | files named above |
| Release manifest, deployment and post-deployment evidence | this folder |
| Maturity, residual risks, dependencies | this folder |
| Architecture, specifications, migration plans, policy and authorization matrices, hazard register, privacy matrix | **not produced by qualification**; they belong to the implementing sessions |
