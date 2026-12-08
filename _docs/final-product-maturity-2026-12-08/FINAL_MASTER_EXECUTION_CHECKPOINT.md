# Final Product Maturity v4.0 — Execution Checkpoint

**Updated:** 8 Dec 2026 (Wave 1→2 transition)
**Wave:** 2 (shared foundations) — Wave 1 P0 largely shipped
**Enablement:** NO-GO (flags OFF; Gates D/F/G external)

## Wave 0 (complete)
- Programme folder, baselines, requirement registry, audit remediation register.

## Wave 1 P0 (shipped / CI)
| Item | Evidence |
|---|---|
| Staff App npm audit | `b51a621` — Actions **success** run `48084516942` |
| Platform CI ops | `f01575fc` — Actions in flight / prior tip |
| Surgical auth/holds | `5953f463` failed typecheck on assessment ActorRole → **fixed locally** (principal-derived); engines honesty + assessment push pending |
| patient-identity | **0.2.1** `b80b4a8` link/assurance/Mode G; **0.2.2** EmpiRegistry (pending push) |
| Insurance ageing | workspace `8b21533` openedOn from first SUBMITTED |

## Wave 2 in progress
| Item | Status |
|---|---|
| Radiology PHONE_NAME_DOB confirmPatientKey | IMPLEMENTED + 4/4 focused e2e (pending push) |
| Surgical finance honesty | engines **0.19.3** settled fee / med: travel: / contractualBasisConfirmed |
| Remittance durable apply | `applyRemittanceBatch` + store; FIXTURE_TESTED |
| EmpiRegistry | patient-identity **0.2.2** InMemory + invariants; product DB host TBD |
| Shared registration UX | PENDING |
| Financial read models in product UIs | PENDING |

## CI watch
- Staff: GREEN `48084516942`
- Platform surgical tip `5953f463` RED (TS ActorRole) — remediation in working tree
- Platform ops tip `f01575fc` — poll

## Next executable actions
1. Push Platform surgical TS fix + engines 0.19.3 vendor
2. Push Radiology confirm gate
3. Push patient-identity 0.2.2 + workspace engines/docs
4. Shared registration framework adoption across verticals
5. Exact-SHA expanded xp against RC (not historical 222 alone)

## Non-goals this session
- No Clinic AWS deploy authorization assumed
- No live Pay / insurance / eKYC / flag ON
