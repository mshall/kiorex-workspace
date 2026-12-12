# Workflow Automation Studio qualification (V5.1 Part 10, 33)

Evidence label: engine BUILT and FIXTURE_TESTED (`automation-studio.ts`, tests in `v51-automation-governance.test.ts`). **No Studio user interface exists yet**; UNVERIFIED as a product.

Delivered (P0 scope: approved templates and controlled configuration, no free-form authoring):
- Publication lifecycle Draft, Validated, Tested, Pending approval, Published, Active, Paused, Retired with guarded transitions; validation and a passing dry run/fixture test are required evidence.
- Separation of duties: required reviews by risk (template-reviewer; security from R2; finance for R3 or finance actions; clinical for R4 or consequential clinical products); the author can neither review nor publish.
- Activation gate: published, qualified at least FIXTURE_TESTED, and every required integration at or above its declared minimum state. A template can never activate an unqualified integration.
- Install grants no permission, enables nothing and starts nothing (`grantedPermissions: []`, `enabled: false`).
- Configuration bounds: typed settings with min/max; locked policy fields (approval role, risk tier, audit, tax) are not configurable.
- Empty templates and templates that contain a provider tax submission action are refused.
- Dry run is a runtime feature (scenario 29): no handler call, no charge, approvals listed, intended steps returned.

Not delivered: visual drag-and-drop builder, Arabic/English authoring UI, execution-history UI. These are tracked as gaps.
