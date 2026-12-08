# Curacel Adapter Readiness

## Documentation validated (2026-12-08)

- OpenAPI: https://docs.curacel.co/openapi.json — version **1.0.0** title Curacel Health Developer API
- Environments: production `https://api.health.curacel.co/api`, sandbox `https://api.sandbox.claims.curacel.co/api`, staging `https://api.avengers.claims.curacel.co/api` (guide)
- Auth: bearer API key / login token (`/v1/auth/login`)
- Key paths: `/v1/claims`, `/v1/claims/{id}`, `/v1/pa-requests`, `/v1/enrollees/single-enrollee`, `/v1/hmos`, `/v1/plans`, `/v1/encounters`, `/v1/attachments`, `/v1/piles/{pileId}/mark-as-paid`

## Implementation

- Module: `platform/engines/insurance-curacel.ts`
- Fixture HTTP: `curacelFixtureHttp()`
- Summary fixture: `platform/engines/fixtures/curacel-health-openapi-summary.json`
- Tests: FIXTURE_TESTED in `insurance-programme.test.ts`

## Status

| Item | Status |
|------|--------|
| Fixture integration | GO |
| Authenticated sandbox | NO-GO — CREDENTIALS_MISSING |
| Production | NO-GO — lifecycle + approval |
| Egypt payer coverage claim | FORBIDDEN until commercial verification |

Successful HTTP transport ≠ payer acceptance ≠ payment.
