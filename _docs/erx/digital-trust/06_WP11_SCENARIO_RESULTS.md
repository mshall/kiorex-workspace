# 06 WP11: the 40 mandatory end-to-end scenarios (spec section 49)

Date 12 Dec 2026. Evidence label for every PASS below: **FIXTURE_TESTED**. Each was run today against synthetic data, the mock or dev signer, in-memory or a private test database, with all flags OFF. Nothing here is legally approved, clinically validated, or tested against a real provider, regulator, key or patient. The spec says all critical scenarios must pass before production activation; PASS here means the platform behaviour is right under test, not that activation is allowed (gates A to F in `04_RELEASE_GATES_AND_ROLLOUT.md` stay open).

Result key: **PASS** = an automated test exercises the scenario and passed today. **PASS + EXT** = passes with mocks; the real counterpart is `BLOCKED_BY_EXTERNAL` (see `03_EXTERNAL_DEPENDENCY_REGISTER.md`). Nothing failed. Repo short names: erx-core (`kiorly-erx-core`), WS (workspace `platform/test`), PLAT (`kiorly-marketplace` apps/api), PH (`kiorly-pharmacy` apps/api), CL (Clinic).

## Runs today

| Suite | Result |
|---|---|
| erx-core `npm test` (7 files) | 125 of 125 pass, `tsc --noEmit` clean |
| WS: wp11 scenarios, digital-trust-engine, country-policy, erx-ai-guard, national-gateway, safety-rules-unified, erx-threat-model | 63 of 63 pass |
| PLAT `rx-verify` unit specs | 18 of 18 pass |
| PH unit (entitlement core, wp5-rules, dispense policy) | 38 of 38 pass |
| PH database e2e (`erx-entitlement-ledger`, `erx-wp5-workstation`, real PostgreSQL 16) | 34 of 34 pass |
| CL integration (`erx-p0`, `erx-wp2-lifecycle`, `erx-signing` ...) and PLAT integration (`rx-security`, `rx-consent`, `rx-choice`) | not re-run for WP11; cited only where listed, they run in each repo's CI |

## The 40

| # | Scenario | Test (file: name) | Result |
|---|---|---|---|
| 1 | Doctor creates an ordinary prescription | erx-core `test/wp11-journey.test.ts`: scenario 1 (two tests) | PASS |
| 2 | Clinical safety alert is triggered | WS `safety-rules-unified.test.ts`: missing reference data yields UNKNOWN (scenario 2 base); hard stop blocks | PASS + EXT (rule sets are SYNTHETIC; clinical review of rules is Gate C, a human) |
| 3 | Doctor resolves or overrides an eligible alert | WS `safety-rules-unified.test.ts`: soft alert override captured with every spec field (scenario 3); regulatory stops not overridable | PASS |
| 4 | Doctor digitally signs | erx-core `wp11-journey`: scenario 4 (session, dev signer, binding, strong auth and verified prescriber required) | PASS + EXT (dev key is L0; no personal certificate exists) |
| 5 | Patient receives and views | erx-core `wp11-journey`: scenario 5 (public view carries no medicine or identifiers)| PASS (view projection only; the wallet screens of WP6 are not device-tested) |
| 6 | Pharmacist verifies | erx-core `wp11-journey`: scenario 6; PH `erx-wp5-workstation.e2e`: scenarios 6 and 7 | PASS |
| 7 | Full authorised quantity dispensed | erx-core `wp11-journey`: scenario 7; PH `erx-wp5-workstation.e2e`: scenarios 6 and 7 (payment only after commit) | PASS |
| 8 | Partial dispensing | PH `erx-entitlement-ledger.e2e`: scenarios 8 and 9; `entitlement.core.node.test`: commit then another reserve | PASS |
| 9 | Another pharmacy dispenses the remainder | PH `erx-entitlement-ledger.e2e` and `erx-wp5-workstation.e2e`: scenarios 8 and 9 | PASS |
| 10 | Two pharmacies dispense concurrently | PH `erx-entitlement-ledger.e2e`: scenario 10 (12 pharmacies, exactly one wins; two-pharmacy race through commit); `erx-wp5-workstation.e2e`: scenario 10 | PASS (real PostgreSQL row locks) |
| 11 | Doctor revokes an unfulfilled prescription | erx-core `machines.test.ts`: scenario 11 | PASS |
| 12 | Doctor replaces a signed prescription | erx-core `machines.test.ts`: scenario 12 | PASS |
| 13 | Revoked prescription presented | erx-core `machines.test.ts`: scenario 13; PLAT `rx-verify.unit.spec.ts`: REVOKED is RED (scenarios 13, 14) | PASS |
| 14 | Prescription expires before dispensing | erx-core `machines.test.ts`: scenario 14; PLAT `rx-verify.unit.spec.ts` | PASS |
| 15 | Signed content modified maliciously | erx-core `rxv2.test.ts`: scenario 15; `machines.test.ts` (signing never falsely SIGNED) | PASS |
| 16 | Structured data differs from signed document | erx-core `rxv2.test.ts`: scenario 16 | PASS |
| 17 | Signing certificate expires | WS `digital-trust-engine.test.ts`: scenario 17 / DT-04 | PASS + EXT (mock certificates; real CA and timestamp authority needed) |
| 18 | Signing certificate is revoked | WS `digital-trust-engine.test.ts`: scenario 18 / DT-04 | PASS + EXT (mock OCSP/CRL) |
| 19 | Signing provider unavailable | WS `digital-trust-engine.test.ts`: scenario 19 (x3: unavailable, failover without enrolment, session); erx-core `signing-session.test.ts`: scenario 19 | PASS |
| 20 | Provider callback forged | WS `digital-trust-engine.test.ts`: scenarios 20 and 21 | PASS + EXT (mock webhook secret) |
| 21 | Provider callback repeated | WS `digital-trust-engine.test.ts`: scenarios 20 and 21 (accepted once, flagged duplicate) | PASS |
| 22 | Patient declines pharmacy data sharing | WS `erx-wp11-scenarios.test.ts`: scenario 22 (dispense, substitute, refill refused without consent; unknown consent refused); PLAT `rx-verify.wp11.unit.spec.ts` consent gate | PASS |
| 23 | Unauthorised substitution | PH `wp5-rules.node.test.ts`: substitution (scenario 23); `erx-wp5-workstation.e2e`: substitution policy ON | PASS |
| 24 | Controlled medication blocked by policy | WS `country-policy.test.ts`: scenario 24; `safety-rules-unified.test.ts`: scenario 24; erx-core `rxv2.test.ts` controlled line refused | PASS + EXT (the real regulator list, E16, is still missing) |
| 25 | Cross-tenant access | WS `erx-wp11-scenarios.test.ts`: scenario 25 (nonce, idempotency and session ledgers are tenant keyed); PH `erx-entitlement-ledger.e2e`: reservations carry the acting tenant, entitlement itself is GLOBAL by decision; PLAT `rx-security.int.spec.ts` (not re-run): pharmacy-bound token | PASS |
| 26 | Cross-country access | WS `erx-wp11-scenarios.test.ts`: scenario 26 (no policy for the country is UNKNOWN_POLICY for every action; identifiable data cannot leave the residency region; cross-border prescription gated) | PASS |
| 27 | Unauthorised administrator tries clinical modification | erx-core `wp11-journey`: scenario 27 (ADMIN and OPS own no transition, every clinical event refused at every stage); WS `erx-wp11-scenarios.test.ts`: scenario 27 (no signing session for admin, ops, job, AI) | PASS |
| 28 | Payment succeeds, dispensing impossible | PH `erx-wp5-workstation.e2e`: scenario 28; `wp5-rules.node.test.ts`: payment never authorises dispensing, compensation | PASS |
| 29 | Medication delivery legally disabled | WS `country-policy.test.ts`: delivery disabled (scenario 29); PH `wp5-rules.node.test.ts` and `erx-wp5-workstation.e2e`: delivery gate | PASS |
| 30 | National integration unavailable | WS `national-gateway.test.ts`: scenario 30 (everything UNAVAILABLE by default; ack required means no ISSUED) | PASS + EXT (no national agreement or sandbox exists) |
| 31 | Sandbox selected in production | WS `digital-trust-engine.test.ts`: scenario 31 / DT-12 (production refuses mock, sandbox, mock evidence) | PASS |
| 32 | AI attempts an unauthorised clinical action | WS `erx-ai-guard.test.ts`: scenario 32 (refused and audited); erx-core `machines.test.ts`: AI_NOT_PERMITTED | PASS |
| 33 | Professional licence becomes invalid | WS `erx-wp11-scenarios.test.ts`: scenario 33 (session refuses inactive or unknown licence and no prescribing authority; policy LICENCE_REQUIRED for doctor and pharmacist) | PASS + EXT (no live licence registry feed) |
| 34 | Patient uses a pharmacy outside the network | PLAT `rx-verify.wp11.unit.spec.ts`: scenario 34 (public level only, professional level needs role and consent, no entitlement answer is never GREEN); PH `entitlement.core.node.test.ts`: disclosure never claims duplicate prevention outside the network | PASS |
| 35 | Unknown regulatory policy | WS `country-policy.test.ts`: scenario 35; PLAT `rx-verify.unit.spec.ts`: scenario 35 never GREEN | PASS |
| 36 | Signing succeeds, response lost | WS `digital-trust-engine.test.ts`: scenario 36 (OUTCOME_UNKNOWN then reconciliation); erx-core `signing-session.test.ts`: scenario 36 | PASS |
| 37 | Dispensing succeeds, event publication down | PH `erx-entitlement-ledger.e2e`: scenario 37 (commit durable, retry replays, nothing counted twice) | PASS (ledger side; the event outbox retry itself is covered by the existing outbox tests, not by this scenario test) |
| 38 | Dispensing correction after fulfilment | PH `erx-entitlement-ledger.e2e`: scenario 38 (appended, both entries stay, journal immutable); `entitlement.core.node.test.ts`: corrections | PASS |
| 39 | Policy version changes while a prescription is active | WS `country-policy.test.ts`: effective-date scheduling and pinning (scenario 39) | PASS |
| 40 | Old signature stays verifiable after certificate or provider migration | WS `digital-trust-engine.test.ts`: DT-05 / scenario 40 (legacy-verify-only algorithm verifies with a warning); erx-core `signing.test.ts`: key rotation keeps retired keys published for the retention period | PASS + EXT (real long-term validation needs a timestamp authority and OCSP archive) |

Counts: 40 scenarios, 40 PASS under test, 0 FAIL. Nine are PASS + EXT (2, 4, 17, 18, 20, 24, 30, 33, 40): production activation of those stays `BLOCKED_BY_EXTERNAL`.

## Gaps found and owner

None failed, but the review found five things to know:

1. **Scenario 37** is proved at the ledger. The "event outbox is down" half relies on the outbox tests in Pharmacy; no single test drives dispensing through a forced outbox outage. Owner: Pharmacy (small follow-up test).
2. **Scenarios 2 and 3** run against the unified rule engine in the workspace with synthetic rule sets. A Clinic integration test that triggers an alert through the real encounter flow was not re-run today. Owner: Clinic, Gate C needs a clinician anyway.
3. **Scenarios 5, 22 and 25** also depend on the PLAT integration specs (`rx-consent`, `rx-security`) and Clinic integration tests, which run in their own CI and were not re-run here.
4. **Egypt policy fixture** keeps pharmacy fulfilment, substitution and refills off until approved (fail closed). Tests assert the refusal, not an approved production value. Owner: counsel and clinical safety committee.
5. **erx-core has no CI of its own**; its 125 tests were run by hand. Owner: platform engineering (add a workflow).

## What only a human or third party can unblock

Counsel opinion on the e-signature, prescriptions and privacy; a qualified trust service provider sandbox and contract (FEDIS, Egypt Trust or other); regulator controlled-drug list; clinical safety committee sign-off on rule sets; EDA and MOH integration agreements; a managed signing key; physical device testing of the patient and doctor screens. All are in `03_EXTERNAL_DEPENDENCY_REGISTER.md`.
