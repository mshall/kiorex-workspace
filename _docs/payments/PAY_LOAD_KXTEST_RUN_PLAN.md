# Kiorly Pay load test on kx-test: script and run plan (WS2, 4 December 2026)

Status: **DEFERRED (4 December 2026, founder: "yes skip it for now").** It will run once a provider sandbox exists. Nothing was changed on kx-test and no request was sent to it. The script and its local proof stay in place (FIXTURE_TESTED). Never against production or the pilot.

Founder items before the run (section 3):
- **P2:** turn `KX_PAY_ORCHESTRATION=true` on for the kx-test platform API during the run.
- **P3:** `KX_PAY_ENVIRONMENT=SIMULATED` and `SYNTHETIC_PSP_SECRET` in the platform secret bag.
- **P4:** a maker-checker control-plane change adding a SIMULATED synthetic account and a `loadtest-` merchant.
- **P5:** a kx-test test product key and the synthetic secret, handed to the operator's shell. The kiorex.api and kiorex.webhooks origins come from the registry.

## 1. The script

`kiorex-platform/apps/api/scripts/pay-load-http.mjs` is a separate load generator (plain Node, no test runner, no database access) that calls the deployed API over HTTPS.

**Each payment:**
1. A signed product-API create (`POST /api/v1/kiorly-pay/v1/payment-intents`, product-key HMAC, an Idempotency-Key, method `card`).
2. A signed synthetic `payment.captured` webhook (`POST /api/v1/pay/webhooks/synth`).
3. Every 10th payment also:
   - replays the create with the same key and body, which must return the same payment;
   - reuses the key with another amount, which must be refused with 409 `IDEMPOTENCY_KEY_REUSED`;
   - replays the webhook, which must not capture twice.
4. After the load (not timed), a GET of every payment checks four things:
   - it is SUCCEEDED;
   - it has exactly one provider session;
   - its amount is the amount created;
   - nothing was refunded.

**Output:**
- create, webhook and end-to-end p50/p95/p99;
- throughput;
- error rate with error codes;
- idempotency counts;
- webhook replay counts;
- double charges;
- the run's tag and payment ids (JSON in `PAY_LOAD_OUT`).

**Proof before kx-test:** `apps/api/test/pay-load-http.int.spec.ts` runs the script as a separate process over real HTTP against a locally listening API, with 26 payments and 3 idempotency replays.
- All 26 payments were captured once, with no duplicate attempt and no secret in the output.
- The guards stop the run before any write. Result: 2 of 2 passing (FIXTURE_TESTED).

## 2. Safety, enforced in the code

| Guard | Rule |
|---|---|
| Host | Only `localhost`, `127.0.0.1`, `test.kiorex.com` and `https://*.test.kiorex.com`. Anything else stops the script. |
| Tenant | `PAY_LOAD_ORG` must be `loadtest-<tag>`, so the real clinic organisation on kx-test is never used. Every subject is `loadtest:<runId>_<phase>_<n>`. |
| Provider | Synthetic only. Webhooks are signed for the synthetic provider; the preflight stops if no synthetic merchant serves the org. |
| Ceilings | Concurrency at most 10; at most 200 payments per phase and 400 in total; at most 20 creates per second; at most 180 s wall time. |
| Circuit breaker | After 20 payments, an error rate above 5 % aborts the run. |
| Flags | The preflight is read-only. If orchestration is off (404 `FEATURE_DISABLED`), it stops and says to ask the coordinator. The script never changes a flag or the control plane. |
| Secrets | Read from the environment of the operator's shell only. They are never printed, written or committed. |

**Planned phases:**
- `smoke:1:10`
- `baseline:5:100`
- `peak:10:200`

That is 310 payments. With the rate cap the run takes under 30 s of load, plus verification. The Egypt launch target is under 5 payments/s, so the peak phase is still a modest multiple of that (about 4x).

Autoscaling: kx-test is one t4g.medium host (2 vCPU, 4 GB) with no autoscaling group, so nothing can scale beyond current limits.

## 3. Preconditions on kx-test (must hold; none is changed by WS2)

| # | Precondition | How it is checked | If not met |
|---|---|---|---|
| P1 | The release is reported healthy by deploy-all | Coordinator message | Wait |
| P2 | `KX_PAY_ORCHESTRATION=true` on the platform API | Preflight: GET methods does not answer 404 `FEATURE_DISABLED` | **Stop and ask the coordinator.** Do not set it. |
| P3 | `KX_PAY_ENVIRONMENT=SIMULATED` and `SYNTHETIC_PSP_SECRET` present in the platform secret bag. The API runs with NODE_ENV=production on kx-test, so the synthetic adapter refuses to sign or verify without it. | First smoke webhook answers 200 | Stop and ask |
| P4 | The in-force control plane has a SIMULATED synthetic provider account and an ACTIVE merchant for `loadtest-20261204` (product kiorly-clinic, EG), routed to that account | Preflight: GET methods selects a merchant | **Stop and ask.** It is a maker-checker change by two super admins. |
| P5 | Test product key for kiorly-clinic on kx-test (key id and secret) and the synthetic webhook secret, handed to the operator's shell | Preflight: no 401 | Ask; never use or invent a production key |
| P6 | API and webhook origins: the `kiorex.api` and `kiorex.webhooks` hosts for env `test`, taken from the registry | Host guard | Use the registry values; never type a production host |

## 4. Run steps (after "healthy")

```bash
cd kiorex-platform && git pull --rebase
export PAY_LOAD_BASE_URL=<kiorex.api origin for test> PAY_LOAD_WEBHOOK_BASE_URL=<kiorex.webhooks origin for test>
export PAY_LOAD_ORG=loadtest-20261204 PAY_LOAD_ACCOUNT=<synthetic account id from the control plane>
# PAY_LOAD_PRODUCT_KEY_ID / PAY_LOAD_PRODUCT_SECRET / PAY_LOAD_SYNTHETIC_SECRET: set in the shell from the kx-test secret store, never on the command line history
PAY_LOAD_DRY=1 node apps/api/scripts/pay-load-http.mjs                                            # preflight only, no write
PAY_LOAD_PHASES=smoke:1:10 node apps/api/scripts/pay-load-http.mjs                                # smoke: 10 payments
PAY_LOAD_OUT=platform/ops/results/pay-load-kxtest-2026-12-04.json node apps/api/scripts/pay-load-http.mjs   # full run
```

**During the run, watch the host:**
- CPU and memory of the `api` and `worker` containers;
- the Postgres connection count.

kx-test also serves the real clinic organisation at small scale (`clinic_link.tf`). Stop with Ctrl-C at the first sign that its services degrade. The load never touches that organisation's data.

## 5. Clean-up and tagging

Payments, attempts and ledger entries are append-only by design, so they are tagged rather than deleted:
- organisation `loadtest-20261204`;
- subject type `loadtest`;
- idempotency keys `loadtest-<runId>-*`;
- payment ids listed in the results file.

They sit in a test organisation that no clinic or patient uses. After the run:
- the coordinator may retire the `loadtest-` merchant from the control plane (maker-checker);
- the synthetic provider's in-memory state resets on the next API restart.

## 6. Recording

Results go in a new dated section of PAY_LOAD_RESULTS (`PAY_LOAD_RESULTS_2026-12-04_kxtest.md`) and the raw JSON goes in `platform/ops/results/`. The section records:
- the phases;
- p50/p95/p99 for create, webhook and end to end;
- throughput;
- error rate and codes;
- idempotency replays, with same-id and refused counts;
- webhook replays;
- verification, including double charges;
- host load.

Label: DEPLOYED-ENV MEASUREMENT (SIMULATED provider). It is not an SLO, and it carries no provider latency.
