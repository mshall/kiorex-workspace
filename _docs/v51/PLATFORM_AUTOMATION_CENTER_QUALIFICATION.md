# Platform Automation Center qualification (V5.1 Part 32, 156-159)

Evidence label: read model BUILT and FIXTURE_TESTED (`platformCenter`). **No user interface.**
Aggregated telemetry only: runs, failures, failure rate and unknown outcomes per workflow version, tenant count and kill-switch state. A test asserts that no execution data, parameters or tenant identifiers appear in the output. Kill switches (global, tenant, product, workflow, integration) exist in the runtime and are tested; global kill pauses in-flight runs at the next step and keeps an unknown-outcome run for reconciliation. Template review roles and separation of duties are in the Studio module.
Not delivered: global workflow catalogue UI, version rollout controls, time-limited audited support access (belongs to the identity/support session), agent registry UI.
