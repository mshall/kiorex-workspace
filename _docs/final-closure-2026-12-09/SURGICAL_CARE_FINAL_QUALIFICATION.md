# Surgical Care & Medical Travel — final qualification (V4.2 Wave 1 item 7), 9 Dec 2026

Decision: **NO-GO for launch** (by design: `kiorex.surgical_care` and `kiorex.surgical_travel` stay launch-locked OFF). No deploy was made by this work. Synthetic data only.
Continues [D_SURGICAL_CLOSURE_REGISTER.md](D_SURGICAL_CLOSURE_REGISTER.md). Authorization: [SURGICAL_AUTHORIZATION_MATRIX.json](SURGICAL_AUTHORIZATION_MATRIX.json) (57 operations, 58 routes, 8 step-up).

## Source and runs
- Repo `mshall/kiorex-platform`, SHA: `40b34f2d5e1e92c12a3159e52874a9656c55016e`
- CI run: [48423378382](https://github.com/mshall/kiorex-platform/actions/runs/48423378382) **failed**: 2115 tests passed, 5 failed in `patient.int` and `imaging-results.int` (no surgical code); both files pass locally 15/15 on `f82a6107`, cause not confirmed (looks intermittent). Every other job passed. Newer run [48424916661](https://github.com/mshall/kiorex-platform/actions/runs/48424916661) at `f82a6107` (includes this work) also failed: gitleaks flagged `apps/api/test/care-hub.int.spec.ts` (commit `b1a8ba2c`, other work) and the `api` job was cancelled at the 90-minute limit. **No green CI run exists yet for a commit that contains this work**
- Local: integration in three shards 2113 passed, 1 failed (an EMPI API-description test, since fixed on `main`), 2 skipped; unit 2571 passed, 3 skipped; web 13; flag-off 88; lint, typecheck, OpenAPI export and Redocly pass. After the final rebase: OpenAPI contract and surgical suites 46/46, typecheck and OpenAPI current. Lab and pharmacy partner URLs were pointed away from dev servers running on this machine
- Migration `20270522100000_surgical_closure_v42` (additive; needs the `btree_gist` extension).

## Requirements
| ID | Requirement | Status | DB invariant / mechanism | Test (apps/api/test/surgical-care-v42.int.spec.ts) |
|---|---|---|---|---|
| S7-1 | Function and object authorization re-checked under transaction locks | IMPLEMENTED_UNVERIFIED | case row `FOR UPDATE` then authorize; scope / representative rows read in the same transaction | authorization re-checked under the row lock |
| S7-2 | Step-up from real identity claims | IMPLEMENTED_UNVERIFIED | signed `acr` + `auth_time` (300 s) checked by `SurgicalPolicyGuard`; no request field | step-up from real token claims |
| S7-3 | Authoritative clinical evidence, immutable versions, re-evaluation | PARTIAL | append-only triggers on evidence version and event tables; revoke / downgrade / reassignment withdraw readiness; re-run before the procedure phase | clinical evidence registry |
| S7-4 | Facility resource registry and DB-level reservation concurrency | IMPLEMENTED_UNVERIFIED | `SurgicalFacilityResource`; GiST exclusion constraint on live holds | facility resource registry |
| S7-5 | Immutable quotation versions and consented amendment | IMPLEMENTED_UNVERIFIED | content-immutability trigger; `(caseId, revision)` unique | immutable quotation versions; amending an accepted quotation |
| S7-6 | Kiorly Pay lifecycle with ledger allocation | PARTIAL | append-only `SurgicalPaymentEntry` with unique `entryKey`; cumulative refund deltas; dispute signal from Pay | Kiorly Pay lifecycle with ledger allocation |
| S7-7 | Case workspaces, Arabic and English | PARTIAL | role-specific server payload; case page shows payments, facility and evidence with bilingual headings and state names | role workspaces |
| S7-8 | Unknown costs stay unknown | IMPLEMENTED_UNVERIFIED | ledger returns null payable / currency without an accepted quote; economics labels unknowns | authoritative-economics unit spec |

IMPLEMENTED_UNVERIFIED means tested locally and in CI (the surgical suites did not fail in CI run 48423378382), not verified at runtime in any environment (flags OFF). Evidence label: FIXTURE_TESTED.

## Residual risk and external dependencies
- EXTERNALLY_BLOCKED: no issuer-verified credential / privilege source. Evidence is clinician-recorded and ops-verified.
- Step-up needs Passport to issue the MFA claims to ops users; only operations marked step-up in the matrix require them, and clinical operations are not among them.
- Pay reports no component-level refunds: provider allocation is pro rata to the accepted quotation. Pay events were exercised by calling the consumer directly, not through a PSP webhook end to end.
- A Pay event that arrives while the flag is OFF is audited and not applied; it needs replay after any enablement.
- A partner settlement / payout from a surgical allocation is not built; the ledger is an allocation record, not a payout.
- Workspaces: no clinician, coordinator or finance action screens were built; those actions are API only. No browser or visual check was done.
- No maximum quotation validity (needs a founder rule). `finance` has no case list.
- Free-text clinical content inside travel payload values cannot be detected.
- Rows written before this migration have no entries in the new evidence or payment tables (flags were OFF; none expected).
