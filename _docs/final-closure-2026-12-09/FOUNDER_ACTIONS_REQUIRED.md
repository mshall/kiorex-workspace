# Founder actions required (final closure, 2026-12-09)

One file for the closure programme. Add a section per action; mark it DONE with the evidence.

## FA-01: let CI read `mshall/kiorex-erx-core` (blocked the workspace `architecture` gate)

State: **DONE**, 10 Dec 2026. The founder created the secret `WORKSPACE_READ_TOKEN` on `mshall/kiorex-workspace` (14:43 UTC); `architecture` run 48571420659 on `104ff5c`: 412 pass, 0 fail, 4 skipped, every repository cloned.

The repository had no such secret before, so the earlier "edit the existing token" steps were wrong. The token is fine-grained and will expire:
renew it before the date chosen when it was created, or the gate turns red again.

## FA-02: confirm the Radiology gates that are ON or unlocked

State: OPEN. The code has had these since `kiorly-radiology` 70744e8 (4 Dec 2026, general availability); there is no matching entry in
`_docs/founder-approvals/DECISIONS.json`. Nothing was changed.

| Flag | Current | Question |
|---|---|---|
| `radiology.enabled` | ON by default, unlocked | confirm |
| `radiology.queue` | ON by default, unlocked | confirm |
| `radiology.pacs.dicomweb` | ON by default, unlocked (nothing reachable until a centre connects a PACS) | confirm |
| `radiology.safety.rule_approval` | OFF, unlocked (a centre may switch it on) | confirm |

Answer "confirm" or name the flags to lock again. The confirmation is then recorded in `platform/registry/feature-gates.json`
(`approval.status`), which CI compares with the Radiology manifest on every run. Per-organisation runtime values were not inspected (UNVERIFIED).

## FA-03: approve one small push to the Clinic `main` branch (a push there deploys the live pilot)

State: OPEN, not urgent. `clinics-management` `kiorex` has `c26bfc26`: the command-center controller imports the entitlements guard and decorator
through their public `.contract` files. It changes two import lines, no behaviour. The same two lines on `main` still use the private files. The
workspace gate reads `kiorex`, so nothing is blocked. Say "push it to main" in the session that will push, or let it ride the next Clinic release.

Update 10 Dec 2026 (`main` f9d61ddb, `kiorex` d8eb5a58): application code still differs in two places, both only on `kiorex`: `c26bfc26` (above) and
`50699ba3` (flag-paused marketplace listings are re-derived at startup). Separately, `v42/acquisition-binding` (9e93678a, 868439f2; adds a database
trigger) is in **neither** `main` nor `kiorex`. Each needs your approval before it reaches `main`, because that deploys the live pilot.

## FA-04: approve the accounting model (ADR-113)

State: OPEN. Draft: `_docs/adr/ADR-113-canonical-accounting-model.md` (management accounting only, nothing implemented). Answer its five questions
with your finance owner or accountant, or say "approved as proposed". Until then claim-to-ledger reconciliation and the revenue definition stay open.
