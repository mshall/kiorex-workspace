# Founder actions required (final closure, 2026-12-09)

One file for the closure programme. Add a section per action; mark it DONE with the evidence.

## FA-01: let CI read `mshall/kiorex-erx-core` (blocked the workspace `architecture` gate)

State: **DONE**, 10 Dec 2026. The founder created the secret `WORKSPACE_READ_TOKEN` on `mshall/kiorex-workspace` (14:43 UTC); `architecture` run 48571420659 on `104ff5c`: 412 pass, 0 fail, 4 skipped, every repository cloned.

The repository had no such secret before, so the earlier "edit the existing token" steps were wrong. The token is fine-grained and will expire:
renew it before the date chosen when it was created, or the gate turns red again.

## FA-02: confirm the Radiology gates that are ON or unlocked

State: **DONE**, 10 Dec 2026. The founder confirmed all four as they stand; no flag value changed. Recorded in `platform/registry/feature-gates.json`,
`_docs/founder-approvals/DECISIONS.json` (FA-02) and `ANSWERS_2026-12-10.md`. Per-organisation runtime values were not inspected (UNVERIFIED).

| Flag | Confirmed state |
|---|---|
| `radiology.enabled` | ON by default, unlocked |
| `radiology.queue` | ON by default, unlocked |
| `radiology.pacs.dicomweb` | ON by default, unlocked (nothing reachable until a centre connects a PACS) |
| `radiology.safety.rule_approval` | OFF, unlocked (a centre may switch it on) |

## FA-03: approve one small push to the Clinic `main` branch (a push there deploys the live pilot)

State: OPEN, not urgent. `clinics-management` `kiorex` has `c26bfc26`: the command-center controller imports the entitlements guard and decorator
through their public `.contract` files. It changes two import lines, no behaviour. The same two lines on `main` still use the private files. The
workspace gate reads `kiorex`, so nothing is blocked. Say "push it to main" in the session that will push, or let it ride the next Clinic release.

Update 10 Dec 2026 (`main` f9d61ddb, `kiorex` d8eb5a58): application code still differs in two places, both only on `kiorex`: `c26bfc26` (above) and
`50699ba3` (flag-paused marketplace listings are re-derived at startup). Separately, `v42/acquisition-binding` (9e93678a, 868439f2; adds a database
trigger) is in **neither** `main` nor `kiorex`. Each needs your approval before it reaches `main`, because that deploys the live pilot.

## FA-04: approve the accounting model (ADR-113)

State: **DONE**, 10 Dec 2026. Approved by the founder: `_docs/adr/ADR-113-canonical-accounting-model.md`, `DECISIONS.json` (ADR-113),
`ANSWERS_2026-12-10.md`. Nothing is implemented yet.

Still open, not blocking the posting maps: write-off and refund amount limits (until set, each needs a second person), and the cut-over date.
