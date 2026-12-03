# Acceptance scenario J: cloud portability (evidence)

Mandate 37 J: provider execution and payment configuration are not coupled to AWS-specific secrets or services. Owner: WS4. Check: `platform/test/pay-cloud-portability.test.ts` (run `cd platform && node --test test/pay-cloud-portability.test.ts`; `WRITE_EVIDENCE=1` refreshes `platform/ops/results/pay-scenario-j.json`).

## First run, 3 Dec 2026: PARTIAL (FIXTURE_TESTED)

Scanned: kiorex-platform working tree `6ac88516`, kiorex-pay-contract `578d8fb`, workspace `bff9588`.

| Check | Result | What it proves |
|---|---|---|
| J1 | PASS (75 files) | Provider execution code (platform `pay`, `commissions`, Paymob, Fawry and Stripe wire code, the pay contract) has no AWS SDK import, no AWS endpoint, no SigV4 signing, no ARN, no `process.env.AWS_*` and no AWS-pinned secret reference. |
| J2 | PASS (16 purposes) | Every PSP secret is named by a cloud-neutral reference `/kiorex/<env>/<purpose>`; the IaC creates a container for each on AWS and on Huawei; every CSMS name fits 64 characters. |
| J3 | PASS (16 x 3) | One payment configuration resolves unchanged through AWS Secrets Manager, Huawei Cloud CSMS and the local store (`@kiorex/engines` `secretStore`, wire-level fakes of each API, no network). |
| J4 | PASS | `infra/tofu/modules/payment_secrets` has identical variables and outputs on AWS and Huawei; the host secret contract `kx_secret_get` exists for both clouds (`deploy/host/kx-lib.sh`; the Huawei path is UNVERIFIED at runtime). |
| J5 | OPEN: 4 couplings | Ratchet below. A new coupling fails the test; a fixed one fails until it is removed from the list. |

## Open couplings (owner WS2 pay-core; integration proposed 3 Dec)

| Id | Coupling | Fix |
|---|---|---|
| J-OPEN-1 | `channel-config/secret-ref.ts` reads a bare `/product/env/purpose` reference from AWS Secrets Manager. PSP references are bare paths, so through that resolver they can only come from AWS. | Re-export `@kiorex/engines` `secretStore`, where a bare path means the store bound by `SECRET_STORE`. |
| J-OPEN-2 | Pay reads provider secrets straight from `process.env`. This is portable, because the deployment injects them on either cloud, but it has no readiness gate on the reference, no rotation awareness, no expiry and no environment pinning. | Resolve `PSP_SECRETS` through `secretStore`: `assertAll` at boot, `resolve` at adapter construction, `resolveForVerification` for webhooks. |
| J-OPEN-3 | `pay-connection.service.ts` shows sandbox references as `/kiorex/staging/...`. The infrastructure and the store use `test`, `pilot` and `prod`. | Take the segment from `SECRET_ENVIRONMENT`. |
| J-OPEN-4 | `PAY_LINK_SECRET` is read from the environment but is missing from the `PSP_SECRETS` catalogue, so it has no reference, no container and no readiness check. | Add the purpose `pay-link-secret` to the catalogue and to the module's `purposes`. |

## Rerun, 3 Dec 2026 (later): still PARTIAL, 2 open

Scanned: kiorex-platform origin/main `f6358d36` (WS2 fixes in `0879bade`), workspace `8f08c64`. WS4 reran the check independently in a clean checkout of that commit.

| Check | Result |
|---|---|
| J1 | PASS (89 files) |
| J2 | PASS (17 purposes, `pay-link-secret` included; per-account `/kiorex/<env>/<name>` references are neutral) |
| J3 | PASS (17 x 3 stores) |
| J4 | PASS |
| J5 | OPEN: J-OPEN-1, J-OPEN-2 |

Closed: J-OPEN-3 (`secretEnvSegment()` reads `SECRET_ENVIRONMENT`) and J-OPEN-4 (`pay-link-secret` added to `PSP_SECRETS`, with a container in `payment_secrets`). Still open: J-OPEN-1 and J-OPEN-2, which WS2 is doing next on engines 0.11.1. Step 7 (`channel-config`) is coordinated by WS4 if that area is busy.

## What is not claimed
- No real call to AWS or Huawei Cloud was made. Huawei facts come from the official API reference read on 3 Dec 2026. The Egypt region, the CSMS endpoint host, the IAM action names and the event type names are unverified (founder actions in `PAY_SECURITY_ARCHITECTURE.md` section 5).
- The platform database-secret bootstrap (`docker-entrypoint.mjs`, `@aws-sdk/client-secrets-manager`) is outside payment code and outside this scenario. On Huawei the host contract injects `DATABASE_URL` instead.
- Scenario J turns PASS when J-OPEN-1 to J-OPEN-4 are closed and the ratchet list is empty.
