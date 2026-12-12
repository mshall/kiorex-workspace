# Business Autopilot: architecture (V5 Part 12), 12 Dec 2026

**Evidence label:** BUILT and FIXTURE_TESTED (pure engine, 9 tests in `platform/test/autopilot.test.ts`). Not wired to any product route or screen. Not deployed (it is a workspace engine, consumed by products later).

## Decision: extend, do not duplicate
The Business Action Center state machine (`platform/engines/fi-action-center.ts`, V4.2) stays the **only** action state machine. Autopilot adds one file, `platform/engines/autopilot.ts`, that:
1. defines the **playbook contract** (Part 130) and refuses to register an unsafe playbook;
2. decides whether a given approved item may run now (**gates**);
3. performs the real domain effect through an **execution adapter** and only then records `complete` through the existing machine, with the adapter's effect reference as the evidence;
4. builds **outcome measurements** from source readings after the window; verification still needs a different person (existing rule).

No new engine number, no new ledger, no new state.

## Automation levels (Part 131)
| Level | Meaning | Rule enforced |
|---|---|---|
| A0 Observe | collect metrics | no adapter, never executes |
| A1 Recommend | evidence-backed recommendation | needs a recommended action |
| A2 Prepare | draft/proposed change a person reviews | no adapter, never executes |
| A3 Execute after approval | executes one specifically approved item | needs adapter, approval, permissions, measurement, timeout, compensation (unless low-risk reversible) |
| A4 Policy-authorized | narrow, low-risk, reversible only | standing policy with approver, expiry and daily cap replaces per-item approval; still passes the state machine (system recommends, policy approves, runner executes); needs compensation |

Risk class caps the level: `CLINICAL` max A2 (Autopilot never executes a clinical decision); `FINANCIAL_COMMITMENT`, `IDENTITY`, `REGULATED`, `MEDIUM` max A3; only `LOW_REVERSIBLE` may be A4.

## Gates before any adapter call (Part 142)
kill switch (global, per organisation, per playbook) → level ≥ A3 → rule matches playbook → approval present and **not expired** (default 72 h) or valid standing policy → only the assignee runs → actor holds the required permissions **now** → current preconditions pass (evaluated at execution time) → daily cap (A4) → adapter exists and matches → idempotency (tenant-scoped, duplicate suppressed) → circuit breaker (opens after 3 consecutive failures) → timeout.

Outcomes: success moves the item to `EXECUTED` with the adapter's effect reference as evidence. Failure, timeout or an empty effect leaves it `EXECUTING` with no value; the same assignee can retry once the idempotency record is `FAILED`. A committed effect can be undone through `compensatePlaybook` (adapter `compensate`, then state `COMPENSATED`, value withdrawn).

## Outcome measurement (Parts 141, 144-145)
`buildMeasurement` returns `null` until the playbook's window has elapsed (no early claims), requires source readings, records confounders in the method text, and feeds the existing `measure` command (integer minor units, same currency enforced). `verify` still needs a person who is not the executor, and realised value exists only on `VERIFIED`. `dedupeVerifiedValue` counts one finding once across playbook versions and re-runs, so benefits are not double counted. Saved staff time is not converted to money here.

## What this does not do (honest limits)
- No product has registered a playbook or adapter yet; the playbook registry file lists the plan, all adapters are NOT_BUILT.
- Standing-policy approvals and approval timestamps come from the caller (`approvedAt`, `executedToday`); persistence of those, an HTTP API, screens and MessagingHub escalation are not built.
- The existing store (`fi-action-store.ts`) is unchanged; the idempotency store used here is the provider one (in-memory in tests; a Postgres implementation is needed before production use).
- Detectors: only 10 rule ids exist (`fi-detectors.ts`). Most domain playbooks need their detector first.
