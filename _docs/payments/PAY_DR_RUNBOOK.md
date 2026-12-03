# Kiorly Pay: disaster recovery runbook

Owner: WS4. Written 3 Dec 2026. It builds on the platform DR material (`infra/tofu/docs/RUNBOOK.md`, `platform/ops/*restore-drill*`) and adds what is specific to payments. Nothing here has been exercised on a payment database with real money; no such database exists yet.

## Targets (founder to approve)

| | Target | Basis |
|---|---|---|
| RPO, payment database | 15 minutes, pilot and production | Continuous WAL archive or managed point-in-time recovery; the daily dump alone (today's design on the single host) gives 24 hours, which is not enough once money moves |
| RTO, checkout | 4 hours | Restore plus verification |
| RTO, back office (reconciliation, payouts) | 24 hours | Payouts pause until integrity is verified |

What makes payment DR different: **the provider is a second source of truth.** After any restore, Kiorex may be missing events that happened at the provider (payments, refunds, disputes). These must be rebuilt from the provider before anyone acts on balances.

## Residency

Backups, archives and DR copies of payment data and payment secrets stay in the same jurisdiction as production: Huawei Cloud Egypt for Egypt production, once that region is verified. There is no cross-region or cross-cloud copy without the founder's written approval, which counsel reviews (mandate 28). Cloud secret services are regional, so recovering the secret store in another region means re-entering the values (rotation runbook), not copying them.

## Scenario 1: database lost or corrupted

1. **Freeze money movement.** Set the payment kill switch (control plane). Checkout shows "temporarily unavailable"; payouts, refunds and settlement imports pause. Webhooks still arrive at the edge. If the API is down, providers retry for their documented retry windows (confirm each provider's window in the provider register).
2. **Restore** to the latest consistent point (point-in-time recovery or the last dump plus WAL). Record the restore point T.
3. **Verify integrity before reopening:**
   - the ledger integrity check passes (balanced per currency, hash chain verifies with `verifyAudit`);
   - every payment row has a matching ledger posting (the testkit `ledger` assertions).
4. **Rebuild the gap from T to now** from the providers:
   - for each provider, list transactions, refunds and disputes since T (provider API or dashboard export);
   - replay the missing webhooks from the provider (where supported), or run the status sweep for every intent created or updated since T;
   - every intent the provider knows but Kiorex lost: create it from provider evidence through the recovery tool (maker-checker), never by hand in SQL.
5. **Reconcile** the affected days (settlement files) and confirm zero unexplained differences.
6. **Reopen** checkout, then webhooks processing, then refunds; payouts last, after finance signs off.
7. **Report:** restore point, events rebuilt, differences found and how they were resolved.

## Scenario 2: region or cloud unavailable

1. Freeze as in scenario 1, step 1.
2. If the outage is short (under the RTO), wait. Do not start a cross-region recovery that the residency rules do not allow.
3. If recovery in another location is authorised by the founder: build the environment from IaC (`infra/tofu`) in the target region; restore the latest in-jurisdiction backup; create new secret containers and **re-enter** the provider credentials (rotation runbook, first insertion) instead of copying them; register the new webhook URLs at each provider; then follow scenario 1 from step 3.
4. The payment code and configuration need no change to move between AWS and Huawei Cloud: only the deployment variables (`SECRET_STORE`, endpoint ids) and the infrastructure change (scenario J).

## Scenario 3: secret store unavailable or key disabled

1. Payments needing a secret fail closed (`KiorlyPaySecretResolutionErrors`). Cached values keep working until their TTL ends. Stale serving is off unless `maxStaleMs` was configured.
2. KMS key disabled or scheduled for deletion: cancel the deletion or re-enable the key at once. Deletion has a waiting period (`key_deletion_window_days`, 30 days by default); after it ends, every payment secret encrypted with that key is gone and all values must be re-entered from the providers.
3. Secret service outage: wait for recovery, or as an authorised emergency inject the needed values as `env:` references through the orchestrator's secret injection. This is time-limited, recorded as an incident, and removed afterwards.

## Scenario 4: provider loses data or disputes a balance

Kiorex's append-only ledger, the webhook inbox (raw bodies) and the settlement files are the evidence. Export them for the affected period with an audited export and send them to the provider.

## Drills

| Drill | Frequency | Evidence |
|---|---|---|
| Restore the payment database to a scratch environment, then run the integrity checks | Quarterly, and before go-live | Restore log, check output |
| Rebuild from the provider sandbox: delete one day of sandbox webhook records in a scratch copy and rebuild them | Twice a year, once a sandbox provider is connected | Rebuilt counts versus the provider |
| Secret store loss: re-enter sandbox credentials into a new container set | Yearly | Time taken, checklist |
| Tabletop: duplicate charge, provider outage, credential compromise | Yearly | Notes and actions |

The existing drill scripts (`platform/ops/product-restore-drill.sh`, `kxtest-restore-drill.sh`) cover database restore. The payment integrity checks and the rebuild from the provider are WS2 tooling that the drills call once it exists.
