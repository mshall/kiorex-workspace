# V5 checkpoint: Laboratory and Radiology workstream (12 Dec 2026)

- Wave 0 done for Parts 6 and 7 (see `LABORATORY_VERTICAL_EXCELLENCE_REPORT.md`, `RADIOLOGY_VERTICAL_EXCELLENCE_REPORT.md`). Source-sampled, nothing VERIFIED_COMPLETE.
- Built: Lab Control Tower API (`mshall/kiorly-lab` PR 15, unit-tested rules, no e2e or screen); Radiology reading-assignment rules (`mshall/kiorly-radiology` PR 19, unit-tested, not wired).
- Next, in order: database e2e test for `GET /control-tower`; a Control Tower screen; wire reading-assignment into a radiologist queue route behind a flag; register lab and radiology playbooks with the Autopilot contract once `v5-surg-travel-auto` publishes it; find the root cause of the intermittent `comms-hub.e2e` failure.
- Kept in its own file to avoid conflicts with sibling workstreams; the lead can fold it into `V5_EXECUTION_CHECKPOINT.md`.
