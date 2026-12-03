# Kiorly Pay synthetic load results, 3 December 2026 (WS2)

Test: `kiorex-platform/apps/api/test/pay-load.int.spec.ts` at main `f6358d36`. Run with `PAY_LOAD=1 PAY_LOAD_OUT=<file>` on a private Postgres 18.3. Raw results: `platform/ops/results/pay-load-2026-12-03.json`.

**What it measures.** Each payment makes the following trip through the platform's own code:
1. a product API call (`POST /kiorly-pay/v1/payment-intents`, signed with the product-key HMAC and carrying an Idempotency-Key);
2. the control plane read (maker-checker document);
3. routing, with the decision stored;
4. the attempt row;
5. the provider session (the synthetic provider, in memory);
6. a signed provider webhook;
7. the capture, with its ledger posting and outbox events.

**What it does not measure.**
- Any real provider: provider latency is zero here.
- Network between client and API: the client is in-process (supertest), so it shares the event loop with the API.
- A deployed environment, TLS, or a load balancer.

So this is a **SIMULATED** capacity baseline for the platform's own path, not an SLO claim. Machine: Apple M5 Pro, 18 cores, 64 GB, a single Node process, one Postgres. Nothing else was running.

| Phase | Concurrency | Payments | Wall time | Payments/s | Create p50 / p95 / p99 (ms) | Webhook p50 / p95 / p99 (ms) | Errors | Duplicate attempts | Ledger balanced |
|---|---|---|---|---|---|---|---|---|---|
| baseline | 5 | 100 | 0.60 s | 167.5 | 17 / 36 / 52 | 10 / 15 / 20 | 0 | 0 | yes |
| growth | 25 | 400 | 2.08 s | 192.4 | 80 / 123 / 137 | 40 / 70 / 84 | 0 | 0 | yes |
| stress | 100 | 800 | 3.65 s | 219.1 | 321 / 412 / 483 | 111 / 138 / 153 | 0 | 0 | yes |

## Reading

- Throughput levels off at about 200 payments/s per process. Above concurrency 25, extra load only adds queueing latency: create p95 goes from 36 ms to 412 ms while throughput gains about 30 %. Each create does several sequential reads and writes (idempotency lookup, control plane, merchant, decision, attempt, intent), and the in-process client competes with the API for the event loop.
- Correctness held at every level. Every payment was captured once, no payment got a second attempt, and every currency balanced. The append-only, idempotent ledger costs no correctness under concurrency.
- Capacity model (to verify in kx-test before any claim):
  - one API instance serves about 150 payments/s with p95 under 150 ms (the growth phase);
  - the Egypt launch target is under 5 payments/s at peak, so one instance has more than 30x headroom;
  - scale horizontally first, since the API is stateless and Postgres is the shared resource;
  - the per-payment control-plane read comes from a 5-second cache (GrowthConfigService); its TTL is 0 in tests, so production will be faster than these numbers.
- Next measurements, owned by WS4 and WS6 on kx-test:
  - the same script against the deployed API over HTTP, with a separate load generator;
  - a soak run of at least 30 minutes;
  - Postgres connection-pool sizing;
  - webhook bursts with the inbox flag on.
