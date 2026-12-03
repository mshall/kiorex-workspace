# Acceptance scenario J: cloud portability (evidence)

Mandate 37 J: provider execution and payment configuration are not coupled to AWS-specific secrets or services. Owner: WS4. Check: `platform/test/pay-cloud-portability.test.ts` (run `cd platform && node --test test/pay-cloud-portability.test.ts`; `WRITE_EVIDENCE=1` refreshes `platform/ops/results/pay-scenario-j.json`).

## Result, 3 Dec 2026 (final): PASS (FIXTURE_TESTED)

Scanned: kiorex-platform origin/main `a399a9ac` (WS2 commits `0879bade`, `47203bba`, `9facb911`), workspace `d374779`. WS4 reran the check independently in a clean checkout of that commit (`WRITE_EVIDENCE=1`, `platform/ops/results/pay-scenario-j.json`).

| Check | Result |
|---|---|
| J1 | PASS (91 files): no AWS SDK, endpoint, signing, ARN, AWS variable or pinned reference in provider execution code |
| J2 | PASS (17 purposes): references are neutral (`secret:` or `env:`); containers exist on AWS and Huawei; CSMS names fit 64 characters |
| J3 | PASS (17 x 3): one configuration resolves through AWS Secrets Manager, Huawei CSMS and the local store |
| J4 | PASS: same IaC interface and host secret contract on both clouds |
| J5 | PASS: no open coupling (J-OPEN-1 to J-OPEN-4 closed by WS2) |
| J6 | PASS: a reference must name its store. Bare paths and cloud-pinned references are refused in pay (`pay-secrets.ts`), in the control plane (`ProviderAccount.secretRefs`) and in `channel-config/secret-ref.ts`. `secret:` is bound by `SECRET_STORE`; with no binding the result is NO_STORE, never AWS. |

Also in place (WS2, checked by WS4 in the code): real mode is refused for every PSP when `SECRET_ENVIRONMENT` is `pilot` or `prod` and no store is bound. The connection check reports `secretStore.state` (`BOUND`, `NO_STORE_BOUND_REAL_MODE_REFUSED`, `NO_STORE_BOUND_ENV_ROUTE`). Webhook verification accepts the previous secret version during a rotation. Readiness uses `assertAll`.

Residual notes (not couplings):
- Closed by WS2 in kiorex-platform `0a074a4c`: an environment is production-class when `SECRET_ENVIRONMENT` is `pilot` or `prod`, or when it is unset and `NODE_ENV=production`, so a production deploy with no store bound refuses real mode. Test deployments set `SECRET_ENVIRONMENT=test` to use the `env:` route; the deployment templates should still set it explicitly.
- Closed 4 Dec 2026 by WS4 in kiorex-platform `9a8582c7`: `channel-config` (comms, providers, web-push) now resolves through the same engine `secretStore`, with its public API and strict grammar unchanged, so there is one resolver (ADR-100 D1). Huawei CSMS needs an explicit `HUAWEI_CSMS_ENDPOINT`. Rerun at `9a8582c7`: J1-J6 PASS.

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

## Second run, 3 Dec 2026: PARTIAL, 2 open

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
