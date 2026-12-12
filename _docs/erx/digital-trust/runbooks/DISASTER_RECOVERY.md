# Disaster recovery guide

Date 12 Dec 2026. Spec section 53. **Targets are not set and no restore has been tested for these capabilities.** Recovery time and recovery point objectives are NEEDS_HUMAN decisions to be taken with the founder and verified by a drill (Gate F). Existing infrastructure documents describe backups of the product databases; this guide adds what is specific to e-Prescription.

## What must survive

| Asset | Why | Where it lives | Recovery note |
|---|---|---|---|
| Prescription snapshots and chain | immutable record of what was signed | Clinic Postgres | restore from the database backup; verify digests after restore (recompute SHA-256 of canonical JSON, compare) |
| Signing sessions and enrolments | proof of how each signature was obtained | Clinic Postgres | verify CONFIRMED rows still satisfy their constraints |
| Signature records and key identifiers | verification of old prescriptions | Clinic Postgres, public key set | public keys must stay available for the retention period (10 years in the signing runbook) |
| Audit chain | evidence | per product | restore, then verify chain continuity |
| Dispensing history, ledger (PLANNED) | prevents double dispensing | Pharmacy, Platform | after restore, replay idempotent ledger operations; a missing reservation fails closed |
| Policy documents and versions | what rule applied when | Platform control plane (PLANNED) | restore with history; never reconstruct by hand |
| Event outbox | integration | per product | redeliver idempotently |

## Principles
- Fail closed after a restore: new signing and dispensing stay off (kill switch) until verification passes.
- A restored database must not resurrect a revoked prescription: after restore, reapply revocations from the audit chain and events; check tokens revoked.
- Never restore over evidence of an incident; restore into a new environment and compare.
- A private signing key is never restored from a document; custody is with the key service (register X-06, X-18).

## Procedure (drill outline)
1. Declare the scenario (database loss, region loss, provider loss).
2. Turn on the kill switch for the scope.
3. Restore the database into an isolated environment from the latest backup.
4. Run integrity checks: snapshot digests, chain continuity, CONFIRMED sessions constraints, token revocation parity with REVOKED snapshots, ledger totals against dispensing history.
5. Compare event ids with what downstream products received; redeliver the gap.
6. Switch traffic, turn signing and dispensing on in steps, watching the metrics.
7. Record times against the targets and file the drill report as Gate F evidence.

## Provider loss
If a trust provider is lost for a long time, existing signatures remain verifiable only if the evidence and timestamps were stored with the prescription (long-term validation capability is UNVERIFIED for every provider). New signing waits for another provider; doctors must enrol again because certificates are provider-specific.

## Open decisions (NEEDS_HUMAN)
RTO and RPO; backup frequency and retention for the new tables; cross-region copy and its residency effect (cross-border default is deny); who may authorise a restore.
