# Founder actions required (final closure, 2026-12-09)

One file for the closure programme. Add a section per action; mark it DONE with the evidence.

## FA-01: let CI read `mshall/kiorex-erx-core` (blocks the workspace `architecture` gate)

State: OPEN. Until it is done, `architecture` is **red on purpose**: a mandatory repository that cannot be cloned now fails the gate instead of
being skipped (`platform/ci-test.sh`).

Exact steps (read-only, one repository added):

1. GitHub, as `mshall`: Settings, Developer settings, Personal access tokens, Fine-grained tokens, open the token used for `WORKSPACE_READ_TOKEN`.
2. Repository access, "Only select repositories": add `mshall/kiorex-erx-core`. Leave permissions as they are (Contents: read-only, Metadata: read-only). Save.
3. The token value does not change, so the secret needs no update. If GitHub makes you regenerate it, put the new value in
   `mshall/kiorex-workspace`, Settings, Secrets and variables, Actions, `WORKSPACE_READ_TOKEN`.
4. Re-run the `architecture` workflow on `main` (GitHub: `mshall/kiorex-workspace`, Actions, architecture, Run workflow). Expected: no "could not be
   cloned" error and a green run.

Checked 10 Dec 2026: runs 48534037700 and 48535334766 fail only on this clone (386 pass, 0 fail in the partial run). With every repository cloned,
the same suite passes locally (407 pass, 0 fail, 3 skipped by design), so no other fix is expected. Do not paste the token into any chat or file.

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
