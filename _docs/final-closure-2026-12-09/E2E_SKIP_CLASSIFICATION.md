# Workspace E2E skipped tests (run 48454925771, commit 56a94a1f, 10 Dec 2026)

547 passed, 68 skipped in the main step. That commit is older than today's product heads, so it is **not** release-candidate evidence.

| Skipped | Tests | Class | Release-critical | Covered elsewhere in the same run |
|---|---|---|---|---|
| `30-security` | 31 | Intentionally optional here | yes | yes: own step, 31/31 |
| `11-nurse-lab` | 5 | Intentionally optional here | yes | yes: own step, 5/5 |
| `41-lab-orders-cross-product` | 8 | Environment-dependent (own stack; `npm run test:lab-orders`) | yes | **no** |
| `58-erx-relay` | 10 | Environment-dependent (own stack; `scripts/rx-relay-stack.sh`) | yes | **no** |
| `40-cross-product-real-clinic` | 5 | Environment-dependent (own stack; `scripts/gap-stack.sh`) | yes | **no** |
| `39-growth-cross-product` | 4 | Environment-dependent (own stack; `scripts/cross-product-stack.sh`) | no (growth journeys) | **no** |
| `39b-corporate-pay` | 4 | Environment-dependent (own stack; `scripts/pay-stack.sh`) | yes when corporate pay is in scope | **no** |
| `54-growth-fraud-seo` (1 test) | 1 | Environment-dependent (needs a production-indexing site) | no | no |

**Result: 31 tests in five suites have no CI step, and 23 of them (lab orders, eRx relay, real Clinic) are release-critical.** The cross-product `test/xp`
suite is not part of `e2e.yml` either (run with `scripts/xp-run.sh`). Not done here: adding these stacks to CI, or running them against current heads.

## Follow-up, 10 Dec 2026: own-stack jobs added

`e2e.yml` now has a `stacks` job with one matrix entry for each of the five suites above (`41`, `58`, `40`, `39`, `39b`). Run 48554939785 (branch commit
`8ccb99d`, dispatched with `only=stacks`): all five jobs passed. The main step was skipped in that run, and the product repositories were at their heads of
that hour, so this is **not** release-candidate evidence. The table and counts above describe the earlier run 48454925771. `test/xp` is still not in CI.
