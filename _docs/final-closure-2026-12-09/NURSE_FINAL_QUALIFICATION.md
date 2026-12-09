# Kiorly Nurse (edition of Clinic): final qualification (V4.2 FINAL)

Date: 9 Dec 2026. Repo `mshall/clinics-management`, base `main` `ad3fa4a7`. Branch `v42-clinic-nurse` (deployed to `main` 10 Dec 2026, see Deployment). Commits `1b4667ae`, `756ad742` (on `kiorex`: `d6c62542`, `a9e04722`, pushed). Levels as in `CLINIC_FINAL_QUALIFICATION.md`: implementer evidence, not scores, nothing above L2.

## Capability audit

| Capability (master prompt s.38) | Status | Level | Evidence or gap |
|---|---|---|---|
| Intake, representatives | IMPLEMENTED_UNVERIFIED | L2 | care-plan requests, patient family links |
| Approved care plans | PARTIAL | L2 | plans are created ACTIVE; there is no clinician approval or signature step on the plan itself |
| Credential-aware assignment | FIXTURE_TESTED (dispatch and shifts) | L2 | **fixed:** private-duty shift booking did not check verification |
| Recurring visits | IMPLEMENTED_UNVERIFIED | L2 | visit plans and scheduler |
| Staff scheduling | IMPLEMENTED_UNVERIFIED | L2 | **fixed:** concurrent double-booking was possible |
| Emergency replacement | PARTIAL | L2 | shift offers and visit reassignment; no one-step "nurse unavailable, reassign all" |
| Visit verification, task documentation, vitals, signing | IMPLEMENTED_UNVERIFIED | L2 | visit records, `VisitVerification`, checklists |
| Medication administration (online only) | FIXTURE_TESTED | L2 | **fixed:** parallel requests could record the same dose twice |
| Safe offline sync (notes, vitals, signing only) | IMPLEMENTED_UNVERIFIED | L2 server | idempotency and revision checks; devices UNVERIFIED |
| Family visibility | IMPLEMENTED_UNVERIFIED | L2 | family updates, grant verification |
| Workforce and route optimisation | PARTIAL | L2 | ranked suggestions (verified, zone, free, continuity) and travel legs from a **mock** maps adapter; no multi-visit optimiser |
| Overtime | MISSING | L0 | pay statement counts visits and shift hours only; needs the agency's overtime rule |
| Visit and shift profitability | MISSING | L0 | pay rates exist; no revenue-minus-cost view |
| Insurance | IMPLEMENTED_UNVERIFIED | L2 | clinic insurance v2 |
| Command Center | PARTIAL | L2 | shares the Clinic command center; no Nurse-specific actions (open incidents, unverified nurses, unfilled offers) |

## Defects found and fixed (all existed on `main` `ad3fa4a7`)
1. **Double-booking a nurse:** shift booking was check-then-insert with no lock. Now a per-clinician lock shared with appointment booking and home-visit assignment.
2. **Shift over a visit, visit over a shift:** neither side checked the other. Now both do.
3. **Unverified nurse or aide bookable for a private-duty shift.** Now refused with the same guard as home dispatch.
4. **Duplicate medication administration under concurrency.** Safety checks and insert now run under a per-patient lock, with row locks on the order and visit record.
5. **Home-visit reassignment race** (including reassigning a visit that had just started).
6. **Check-in and check-out** could be replayed and overwrite times; the handover target could be any user id.

Tests: `nurse/nurse-integrity.integration.test.ts` 5/5 (6 parallel bookings give 1; 6 parallel administrations give 1; negative cases).

## Residual risks
- An offer accepted just before a server crash can stay ACCEPTED with no shift booked.
- Direct (non home-visit) appointment booking does not check shifts.
- Nurse flags and live behaviour were not changed or verified.

## Test results
Local runs on 9 Dec 2026, fresh private databases, before the deploy.

| | `main`-based (`756ad742`) | `kiorex` (`a9e04722`) |
|---|---|---|
| Typecheck, API and web build, secrets check | pass | pass |
| Web unit | 297 pass | 297 pass |
| API unit | 2228 pass, 2 skipped | 2228 pass, 2 skipped |
| API integration | 1486 pass, 1 skipped | 1512 pass, 1 skipped |
| Money-path coverage gate | pass | pass |
| Playwright golden and telehealth | 5 of 5 | not run |

`e2e/v42-command-center.spec.ts` passed 2 of 2 on the `main`-based tree just before the commit.

## Deployment (added 10 Dec 2026)
Founder approved the push. `main` `6596b8b2` (the two commits above, rebased onto `cf056d70`) was deployed to AWS: [run 48386678650](https://github.com/mshall/clinics-management/actions/runs/48386678650), CI test and deploy succeeded, post-deploy smoke passed (health, database, login). The full local CI list and golden and telehealth flows also passed on the rebased tree (integration 1512 pass, 1 skipped). Unauthenticated check: `/api/v1/fi/command-center` returns 401, so the route is live. The Command Center stays OFF (`CLINIC_COMMAND_CENTER_ENABLED` unset). **Not verified signed-in:** the nurse booking rules and the Command Center were not exercised on the live pilot, so nothing is claimed at L4.
