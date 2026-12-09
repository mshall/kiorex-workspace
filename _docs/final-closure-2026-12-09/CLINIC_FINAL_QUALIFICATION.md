# Kiorly Clinic: final qualification (V4.2 FINAL)

Date: 9 Dec 2026. Repo `mshall/clinics-management`, base `main` `ad3fa4a7` (deployed to AWS). Branch `v42-clinic-nurse`, commits `1b4667ae`, `756ad742` (on `kiorex`: `d6c62542`, `a9e04722`, pushed) (deployed to `main` 10 Dec 2026, see Deployment).

## Levels used
Rubric v1.0.0 (`MATURITY_RUBRIC.md`). These are the implementer's evidence notes, **not scores**; the independent qualification workstream scores. Nothing is claimed above L2, because L3 needs an independent end-to-end run on the exact SHA. "Existing" rows come from a code and test inventory; their browser specs were not all re-run here, and the live pilot was not signed into.

## Capability audit

| Capability (master prompt s.33) | Status | Level | Evidence or gap |
|---|---|---|---|
| Consultation workspace, longitudinal chart | IMPLEMENTED_UNVERIFIED | L2 | `encounters`, `patients`, `clinical` modules with integration suites |
| Documentation, signing, amendments | IMPLEMENTED_UNVERIFIED | L2 | encounter sign-off trail, `EncounterAmendment`; `cl05` Playwright spec exists |
| Specialty templates | IMPLEMENTED_UNVERIFIED | L2 | CL04 suites |
| Appointments, waiting list | IMPLEMENTED_UNVERIFIED | L2 | booking advisory lock; waitlist autofill |
| Prescriptions | IMPLEMENTED_UNVERIFIED | L2 | eRx signing built, flags OFF, legal validity externally blocked |
| Lab and radiology referrals, authorised results | IMPLEMENTED_UNVERIFIED | L2 | lab orders, radiology referrals |
| Critical result acknowledgment | IMPLEMENTED_UNVERIFIED | L2 | `LabCriticalAlert`, `/lab-orders?tab=critical` |
| Clinical inbox (one place for everything a doctor must act on) | PARTIAL | L1 | critical tab and mobile alert inbox exist; no unified web inbox |
| Connected follow-up | IMPLEMENTED_UNVERIFIED | L2 | lab follow-ups, recall campaigns |
| Billing, insurance | IMPLEMENTED_UNVERIFIED | L2 | remittance integrity is owned by the Phase E session |
| Doctor compensation | IMPLEMENTED_UNVERIFIED | L2 | commission rules, doctor statements |
| Room utilisation | MISSING | L0 | appointments store `roomLabel`; nothing reports on it |
| Branch profitability | IMPLEMENTED_UNVERIFIED | L2 | RP-04 `branch-pl` |
| Service profitability | PARTIAL | L2 | **new:** invoiced amount per service. Direct cost per service is not recorded, so no margin |
| Retention intelligence | PARTIAL | L2 | **new:** lapsed-patient count (90 to 180 days). No cohort curves or outreach list |
| Executive Command Center | PARTIAL | L2 | **new**, see below. Server switch OFF |
| Business Action Center | PARTIAL | L2 | **new:** engine workflow with assignment and approval. No snooze; see engine gaps below |
| Productivity targets (registration ~60 s, lookup ~10 s, booking ~30 s) | UNVERIFIED | none | **not measured.** No timing harness exists |

## Built in this session
Command Center on the shared Financial Intelligence engine (`@kiorex/engines` 0.22.0; 0.20.0 before).
- API `/api/v1/fi`: `GET command-center`, `POST detect`, `GET actions`, `GET actions/:id/events`, `POST actions/:id/commands`. Web `/command-center` (AR/EN, RTL), built on the shared card kit.
- Metrics come from the engine over this organisation's invoices, payments, refunds, expenses and claim lines. A metric without source data shows "Not available", never zero or a guess. Not statutory accounts.
- Business Action Center: findings are recorded as actions with the engine's workflow (investigate, analyse, recommend, approve, assign, execute, measure, verify), version checks, maker-checker, append-only history. Migration `20270411090000_v42_fi_action_center` (additive: `fi_action`, `fi_action_event`, with RLS).
- Off unless `CLINIC_COMMAND_CENTER_ENABLED=true` (404). Owner or group admin only; `mod_reports` entitlement.
- Evidence: `command-center.integration.test.ts` 3/3 (off by default and role; reconciliation; tenant isolation; unsupported margin; RTL; detect once; version conflict; maker-checker; cross-organisation 404; append-only history). `e2e/v42-command-center.spec.ts` 2/2 locally (English and Arabic) with demo seed data. That data produced **no findings**, so the action steps were not exercised in the browser.

### Not done in the engine adoption
No daily scheduler (findings are recorded by a button). No digital-twin route. No briefing or communication templates. Only owner and group admin hold the permissions, so an assignee without them cannot execute an action. The `fi_*` tables have no tenant foreign key, so tenant export and offboarding do not include them yet. The old `clinic-fi-snapshot.ts` is superseded and unwired.

## Decisions needed from the founder
1. Switch the command center on for the pilot? It is a visible change for a general clinic, so it stays OFF.

## Residual risks
- Direct appointment booking does not check private-duty shifts (Nurse organisations only).
- The command center reads the period's records into memory; fine at pilot volume, needs aggregation SQL before large organisations.
- No production or signed-in verification of anything above.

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
