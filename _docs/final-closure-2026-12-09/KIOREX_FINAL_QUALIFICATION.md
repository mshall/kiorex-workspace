# Kiorex patient experience: final qualification (V4.2 FINAL), 9 Dec 2026

Decision: **NO-GO for launch**. The new work is behind `kiorex.resolution_center` and `kiorex.patient_care_hub`, both launch-locked OFF (gate label GCARE1). No manual deploy, no real send, synthetic data only. The additive migration applies wherever a push to platform `main` deploys.

## Source and runs
- Repo `mshall/kiorex-platform`, SHA: `f82a6107e64a535d4f4f07f852f983997417e2c4` (commits `b1a8ba2c`..`f82a6107`)
- CI run: https://github.com/mshall/kiorex-platform/actions/runs/48424916661 (in progress when this was written; not a pass)
- Local: on the pushed head: API lint, typecheck and unit (2597 passed, 3 skipped), workspace lint and typecheck, web build, budgets and tests (525), ops (504), widget (13), Redocly, and the care-hub, flag-off, contract and surgical integration suites (152). The OpenAPI export and the full integration suite were last run on earlier bases: the full run had 3 failures out of 2120. Two (growth config propagation, marketplace transaction timeout) passed on rerun. `ws5-late-success` (lab booking still awaiting payment ends up refunded) also fails on untouched `main` at `3b910a73`, passed on some earlier runs, and is **unexplained**; it needs the payments owner. Playwright care-hub (2/2) ran before the final rebases
- Migration `20270523090000_care_hub` (additive).

## Levels
Levels follow `MATURITY_RUBRIC.md` v1.0.0. These are the implementing session's claims, **not evidence and not a score**: the rubric gives scoring to the independent qualification workstream, and L3 needs an independent end-to-end run, so nothing here is claimed above L2.

| Capability | Existed before | Added now | Level | Main gap to the next level |
|---|---|---|---|---|
| Discovery, pricing, availability, booking | yes | none | UNVERIFIED (not re-audited) | re-audit and deployed E2E |
| Family profiles, Health Passport, records, prescriptions, pharmacy, diagnostic orders | yes | none | UNVERIFIED (not re-audited) | same; identity and delegation belong to v41-identity |
| Insurance-aware search, Insurance Wallet | insurance profile and memberships, flag OFF | none | UNVERIFIED (partial, not re-audited) | wallet view, insurer integration (external) |
| Customer Resolution Center | one-field complaint with an SLA | lanes, severity, deadlines, owner role, evidence, second approver, patient verification, console queue | L2 (patient screens also have my own local E2E) | independent E2E, console E2E, named owners and response targets, contracts catalogue |
| Connected Care closed loops | none in the platform | detection of unscheduled lab and imaging referrals, delayed and held results, paid orders not handed over, prescriptions not ordered through Kiorex, missed follow-ups, pending passport approvals, unconfirmed care plans; escalation of the safety and handoff ones into cases | L2 | see "Not covered" |
| Healthcare calendar | follow-up reminders and per-booking .ics | one view of appointments, care visits, lab visits, follow-ups, medicine times | L2 (own local E2E) | independent E2E; dependants' names on entries; surgery dates |
| Medication reminders | none | patient-written reminders, calendar file with alarm | L2 (own local E2E) | independent E2E; no push (needs MessagingHub template and consent) |
| Expenses and refund visibility | own payments and refunds APIs | totals per currency, Kiorex payments only | L2 | UI checked with fixtures only; cash at providers unknown by design |
| Healthcare Navigator | WhatsApp booking assistant (gated) | web guide using fixed rules, no AI, no clinical advice, emergency routing | L2 (own local E2E) | independent E2E; it is **not** an AI navigator; clinical AI stays OFF |
| Unified patient home | patient home (refreshed by another session) | entry points on the Account page only | UNVERIFIED (partial) | open steps are not surfaced on the home screen or in the main navigation |
| Native app (apps/mobile) | existing | none | L0 for the new screens | build the same screens |

## Invariants and where they are tested
`apps/api/test/care-hub.int.spec.ts` (14, real PostgreSQL), `care-hub.core.unit.spec.ts`, `flag-off.contract.int.spec.ts`, `apps/web/src/__tests__/careHub.test.tsx` (8), `apps/web/e2e/care/care-hub.spec.ts` (2).

| Rule | Enforced by | Test |
|---|---|---|
| Patient cannot set lane or severity | server classification; unknown fields stripped | negative HTTP test |
| Support sees only the ordinary lane, finance only money | role to lane map; other lanes answer 404 | lane test |
| Sensitive outcome needs evidence and a different approver | service check and DB CHECK constraint; approval needs step-up | maker-checker and DB tests |
| Trail cannot be edited or deleted | DB triggers on events and evidence | DB test |
| No double take, no duplicate on replay | version compare-and-set; unique `sourceKey` | concurrency tests |
| Loops never message anyone | no send path in the module | message count unchanged |
| Own records only; console loop list has no patient or clinical content | `sub` scoping | cross-account tests |

## Not covered (do not read as done)
- Unacknowledged critical findings: the platform holds no critical flag; this belongs to the lab and radiology products.
- Nursing care-plan steps after confirmation, clinic and dental internal handoffs, surgery to recovery (v41-surgical), pending family grants.
- Loops are detected from Kiorex records only; care arranged outside Kiorex looks open. The wording says so for prescriptions.
- The hourly scan reads at most 2000 candidates per kind. Above that it closes nothing (each patient's own view still closes theirs) and misses the rest: it needs paging before scale.
- Clinical safety cases are owned by `ops_admin`: there is no clinical role in the platform.
- Account deletion keeps resolution cases (a record of the complaint); retention period needs counsel.

## External actions and follow-ups
1. Founder: confirm response targets, lane owners and AR/EN wording, then record GCARE1. Emergency copy still carries the existing CMO approval gate.
2. Add the two flags to the `@kiorex/contracts` flag catalogue (they exist only in the platform catalogue).
3. Home-screen and navigation entry points, mobile screens, console E2E.
