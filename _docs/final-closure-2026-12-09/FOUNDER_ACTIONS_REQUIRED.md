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
4. Re-run the `architecture` workflow on `main`. Expected: no "could not be cloned" error.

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
