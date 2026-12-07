# Founder approval decisions

Interactive triage lives in the Cursor canvas
`founder-approval-engineering-backlog.canvas.tsx`
(decisions persist in its `.canvas.data.json` sidecar).

When you click **Send decisions to agent** in the canvas (or ask in chat),
the agent must:

1. Read the canvas sidecar decisions (and/or the prompt summary).
2. Sync them into [`DECISIONS.json`](./DECISIONS.json) in this folder (git-tracked).
3. Proceed only on items marked `approve` or `approve_build_only`.
4. Never enable flags, live Pay, live messaging, or acquisition invites on
   `approve_build_only` — code only, flags stay OFF.
5. Leave `postpone`, `reject`, `need_info`, and `undecided` alone unless you
   change them.

Status vocabulary:

| Status | Meaning |
|---|---|
| `undecided` | No choice yet |
| `approve` | Proceed with the recommended path in the item (including enablement/gates when that is what the item asks) |
| `approve_build_only` | Engineering may implement/ship behind OFF flags; do **not** turn features ON or go live |
| `postpone` | Not now; keep as backlog |
| `reject` | Do not build / do not enable |
| `need_info` | Agent should ask clarifying questions before acting |
