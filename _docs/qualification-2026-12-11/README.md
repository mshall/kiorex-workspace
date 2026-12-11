# Qualification: Surgical Care & Medical Tourism 2.0 and Universal Identity 1.0

11 Dec 2026. Independent qualification of the first-round implementation. All data synthetic, all flags OFF, no production change.

## Update, 11 Dec (later the same day)

- Merged into kiorly-marketplace after the measurements below: pull requests 32, 35, 37, 40 and 45. Pull request 38 (facility and branch choice) is still open.
- Re-run on kiorly-marketplace `be5dac67`: the surgical, identity, medical-travel and revenue-assurance suites, 135 of 135 pass, including the scenario that failed below (S-131).
- Not re-run: the full integration suite, the simulation and the performance measurements. The scenario counts, matrices and registries below were not regenerated and describe the earlier commits.
- GO/NO-GO decisions are unchanged.

## Verdict

- **No capability is GO.** Surgical: 19 conditional, 13 no-go. Identity: 19 conditional, 8 no-go. "Conditional" means local and kx-test use with synthetic data only.
- **Real patients, real partners, restricted production and commercial launch: NO-GO.**
- Evidence level is FIXTURE_TESTED. Code is on kx-test with the flags off; its behaviour there is **UNVERIFIED**.
- Maturity: nothing reaches L4. The 90/100 target is not met and no weighted score is claimed.

## Tests (one developer laptop, local PostgreSQL)

| Run | Passed | Failed | Skipped |
|---|---|---|---|
| Existing platform suites for these programmes (20 files) | 250 | 0 | 0 |
| New scenario suites (surgical and identity) | 43 | 1 | 0 |
| Synthetic revenue simulation | 1 | 0 | 0 |
| Account workspace suites | 19 | 0 | 0 |

Commits: kiorly-marketplace `b00f57a8` (performance and restore measured on the earlier `b11d344d`), kiorly-account `51ef2d97`. The full platform suites run in GitHub Actions; they were not repeated here.

| Mandatory scenarios | Pass | Pass (part only) | Fail | Not run |
|---|---|---|---|---|
| Surgical (145) | 117 | 12 | 1 | 15 |
| Identity (140) | 105 | 14 | 0 | 21 |

Every scenario has a result and a reason where not run: [surgical](../surgical-medical-tourism-v2/COMPLETE_SURGICAL_V2_E2E_RESULTS.json), [identity](../universal-identity-v1/COMPLETE_UNIVERSAL_IDENTITY_E2E_RESULTS.json). Results are computed from runner reports.

## Defects found

| ID | What | State |
|---|---|---|
| D-QUAL-06 | Completion evidence could be saved without its audit record when the audit write failed (S-131) | fix in kiorly-marketplace PR 32, re-tested pass on its first head; not merged |
| D-QUAL-07 | A patient could not reject a travel quotation (S-015) | fix in PR 37, not merged, not re-tested here |
| D-QUAL-12 | Identifier lookup read every record of an authority: at 100,000 practitioners P50 33 s and 13% errors | fix in PR 35, re-measured: P50 76 ms, no errors; not merged |
| D-QUAL-10 | No personal patient context in the switcher; no facility or branch choice | first part merged (kiorly-account PR 7); second in PR 38, not merged, not re-tested |
| D-QUAL-01 | Matcher missed given-name typos | improved: 17 to 10 of 400 missed at 1,000,000 identities |

## Not built (recorded as NOT_RUN)

Agency coordination of the six medical products and agency product entitlements (no owner); recording of direct patient payments (in PR 32); identity lineage in revenue assurance (in PR 32); surgeon portal screens; white label; external calendar connectors; telemedicine earnings; facility and agency reviews; group financial consolidation; AI revenue advisor; event delivery to consumers; multi-region residency.

## Measured results

**Revenue assurance simulation** (20 surgeons, 10 hospitals and branches, 10 agencies, 1,000 patients, 500 domestic and 500 travel cases): precision 1.00; recall 0.968 over cases the platform could observe (184 of 190). The 6 misses are invoice differences at the two hospitals that sent no statement. 30 further off-platform cases leave no trace and cannot be detected. Fee calculation 240/240, attribution 480/480, duplicate statement imports refused 8/8, nothing raised twice on a second scan. Estimated exposure EGP 3,657.50; confirmed recovery 0 (no bulk investigation was run). [Details](../surgical-medical-tourism-v2/REVENUE_ASSURANCE_SIMULATION_RESULTS.json).

**Identity scale** (100,000 practitioners, 100,000 workforce, 10,000 organisations, 25,000 facilities, 200,000 relationships): apart from identifier lookup, P99 stayed under 0.5 s at 20 concurrent; one winner in contended slot booking; no deadlocks. Backup restored with identical counts (dump 1.9 s, restore 10 s, 8 MB). [Details](PERFORMANCE_AND_CONCURRENCY_RESULTS.json).

**Patient matching:** no wrong person was auto-verified at 10,000 or 1,000,000 identities. [Details](IDENTITY_MATCHING_EVALUATION.json). This is not a practitioner or organisation matching evaluation.

## The programme questions

| Question | Answer (fixtures only) |
|---|---|
| What existed and was reused? | Surgical care V1, patient identity, Passport, Pay ledger, shared engines. No new engine, ledger or vertical. |
| What is new? | Provider, organisation, facility, branch and workforce registry; relationships and contextual authorization; professional calendar, home and profiles; medical travel and agencies; revenue assurance. |
| One canonical identity for practitioner, organisation, facility? | Yes inside the platform. Products have resolver clients; none has run against a live registry. |
| One doctor across clinics, hospitals and agencies; one hospital, many doctors? | Yes. |
| Practitioner as patient without exposure? | Yes in the tested routes. |
| Privileges per procedure and branch; revocation blocks new bookings? | Yes in surgical care. Other products do not consult them. |
| Can several agencies offer the same surgeon and hospital; agencies independent and isolated? | Yes. Agency private operations are API level. |
| Does the platform contract hotels or transport? | No. Every package names a responsible agency. |
| Domestic and international journeys operational? | Neither is operational for real use. Both are fixture-tested. |
| Attribution durable and fees from approved agreements only? Existing patients excluded? | Yes. Legal approval references in tests are synthetic. |
| Duplicate financial posting prevented? | Yes under concurrency tests. |
| Calendar conflicts prevented, free/busy private? | For connected channels only. |
| Are all CI checks green? | **Not confirmed.** At 11 Dec 02:10 UTC CI for kiorly-marketplace main `b00f57a8` was still queued, and fix pull requests 32, 35, 37 and 38 were open with checks pending. See the manifest for each repository. |
| What is deployed? | kx-test only, flags off. See [deployment evidence](FINAL_DEPLOYMENT_EVIDENCE.json). The Clinic live pilot was not touched by this qualification. |
| Launch-locked | all new surgical, travel, identity and professional flags |
| Approvals and founder actions | [dependencies](EXTERNAL_DEPENDENCIES_AND_APPROVALS.md) |

## Not qualified in this pass

Browser, Arabic RTL and accessibility; independent penetration test; deployed regression; deployment rollback; event propagation; multi-node behaviour; competitive benchmark; pilot operating model. Security results are limited to the authorization, isolation and step-up tests inside the suites above; findings are not published here.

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
