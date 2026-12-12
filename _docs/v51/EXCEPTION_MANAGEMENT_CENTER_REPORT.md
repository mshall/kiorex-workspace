# Exception Management Center report (V5.1 Part 12)

Evidence label: engine BUILT, FIXTURE_TESTED (`exception-center.ts`). No UI, no persistence, not yet fed by product detectors. It links to Business Action Center items (`actionRef`) rather than duplicating `fi-action-center`.

- Taxonomy: 18 kinds (identity, registration, booking, clinical workflow, medication, inventory, lab sample, imaging study, sterilization, workforce, financial, insurance, integration, communication, surgical, medical travel, security, data quality), each routed to a responsible role.
- Lifecycle Detected, Classified, Assigned, Investigating, Action required, Resolved, Verified, Closed (and Cancelled); verification by a different person than the resolver; close only after verification; reopen counted; overdue items escalate and never disappear.
- Assignment refuses an unqualified role. Clinical-sensitive kinds are invisible to unrelated administrators and the owner role.
- De-duplication: repeats of a low-risk exception inside a window are counted, not re-alerted; critical, security and clinical-sensitive exceptions always alert.
- Exception-first workspace orders by severity then SLA with the next action and whether the viewer may act. Bulk resolution refuses critical, clinical, security and financial items and audits each item.
