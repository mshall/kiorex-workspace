# Kiorly Pay: DR drill record, kx-test, 4 Dec 2026

Owner: WS4. Approved by the founder ("go ahead with the alerts and the DR drill"), relayed by the coordinator session. Scope: **kx-test only** (AWS account kx-test, eu-central-1). Evidence label: **DEPLOYED-ENV DRILL (kx-test, synthetic data)**. No live Clinic resource was touched; no data was copied out of kx-test. No secret values appear below.

## What was restored, and why this way

kx-test runs PostgreSQL 16 in a container on the EC2 host `kx-test-host-0` (`database.mode = "host"`); its data lives on the encrypted EBS volume `kx-test-data` (20 GB gp3, mounted at `/srv/kx`). It has no RDS instance. The only RDS instance in the account is the **live Clinic database**; its snapshots hold live data and were **not used**.

A temporary RDS restore was not possible without changing kx-test's managed network: the kx-test VPC has one subnet (eu-central-1a), and an RDS subnet group needs two AZs. The drill therefore restored the volume snapshot to a new volume attached to the kx-test host. It started a separate, temporary PostgreSQL container on that volume with `--network none`, so the container had no network interface, no published port and no public access, and was reachable only through `docker exec` over SSM.

## Timeline (UTC)

| Step | Time | Elapsed |
|---|---|---|
| Temporary snapshot `snap-001849020503cd1e9` of `kx-test-data` started | 01:24:33 | |
| Snapshot completed | 01:25:49 | 76 s |
| **Restore started** (create volume from snapshot) | 01:26:02 | 0 s |
| Volume `vol-033c06faa5b8d9853` available and attached as `/dev/sdg` | | 33 s |
| Mounted; PostgreSQL crash recovery (redo 0/2C306EF0 to 0/2C33A878, 206 kB WAL), ready to accept connections | 01:26:37 | |
| **First successful query (usable DB)** | 01:26:39 | **37 s = RTO** |
| Checks finished, cleanup started | about 01:27:50 | |
| Volume and snapshot deleted, NotFound confirmed | 01:28:09 | |

## Results

**RTO (snapshot to usable database): 37 s.** This covers the database only. A full environment rebuild (IaC, host, app containers) is not included; the target in `PAY_DR_RUNBOOK.md` is 4 h for checkout.

**RPO:**
- **For this drill snapshot: 2 min 0 s of writes lost.** The newest platform write in the restored copy was at 01:24:05, and the snapshot point was 01:24:33. When the drill compared counts, the newest live write was at 01:26:05. 7 platform rows written after the snapshot are absent from the copy, as expected. Snapshot age at the moment the DB was usable: 2 min 6 s.
- **For kx-test as it is configured today: about 24 h.** The daily EBS snapshot policy has never captured this volume (finding 1). The only scheduled backup is the daily S3 dump: the newest one at drill time was `dumps/test/platform/2026-12-03.sql.gz` (written 2026-12-03 01:30:22), which is 23 h 56 min older than the last live write. This does not meet the proposed payment RPO of 15 min.

**Row counts, restored copy vs live at the end of the drill:**

| Database | Restored | Live | Difference |
|---|---|---|---|
| platform | 32,797 rows, 246 tables | 32,804 rows, 246 tables | 7 rows written after the snapshot |
| lab | 37,934 rows, 188 tables | same | none |
| pharmacy | 5,819 rows, 123 tables | same | none |
| passport | 3,917 rows, 32 tables | same | none |
| radiology | 19 rows, 55 tables | 20 rows, 56 tables | `public.staff_links` created on live after the snapshot |
| dental | 10 rows, 51 tables | 11 rows, 52 tables | `public.staff_links` created on live after the snapshot |

**Pay ledger integrity (platform, restored copy):**
- per currency: `EGP`, 56 entries, debit 357,600 = credit 357,600, imbalance **0**;
- transactions unbalanced in any currency: **0**;
- ledger entries without a `LedgerTx`: **0**.

**Smoke checks (platform, restored copy):**
- Prisma migrations: 103 applied, 0 failed or unfinished.
- `amcheck` `bt_index_check` on all 712 B-tree indexes in `public`: no errors.
- PaymentIntent 8, PaymentAttempt 0, Refund 1, Payout 6, PayWebhookInbox 0, ProviderWebhookReceipt 0, AuditLog 797; active pay kill switches 0.

## Cleanup proof

- Container `kx-drill-pg` removed (`docker ps -a` shows 0); `/mnt/kxdrill` unmounted and removed.
- `aws ec2 describe-volumes --volume-ids vol-033c06faa5b8d9853` returns `InvalidVolume.NotFound`.
- `aws ec2 describe-snapshots --snapshot-ids snap-001849020503cd1e9` returns `InvalidSnapshot.NotFound`.
- Resources tagged `Purpose=ws4-dr-drill`: 0 volumes, 0 snapshots.
- All 11 kx-test application containers were still healthy after cleanup.
- Cost of the drill: about 2 minutes of one 20 GB gp3 volume plus the snapshot's changed blocks for about 4 minutes, under USD 0.01.

## Findings

1. **kx-test has no EBS snapshots (DR gap, IaC drift).** `modules/database/aws/main.tf` sets `KxSnapshot = kx-test` on the data volume, and the DLM policy `policy-09083d83a8d8c678a` (enabled, daily at 02:15) targets that tag. The live volume `vol-05b6476d966eb1c15` does not carry the tag, and the account holds no snapshots of it. Fix: a reviewed `tofu plan` of `envs/test` should show the tag being re-added; apply it, then confirm that a snapshot appears after 02:15. This needs human approval (it is an infra change beyond this drill). The same check is needed on pilot and prod before go-live.
2. **The real backup is a daily dump, so RPO is about 24 h.** That is fine for kx-test. For payments, pilot and prod need WAL archiving or managed point-in-time recovery (runbook target 15 min).
3. The daily S3 dumps are not exercised by this drill. `platform/ops/kxtest-restore-drill.sh` covers them (Gate F).
4. **Wording in `PAY_DR_RUNBOOK.md`:** the ledger integrity check described there ("balanced per currency") was run here as SQL. When WS2 ships the integrity tool, the drill should call it instead.


### Finding 1: cause and prepared fix (not applied; awaiting founder approval)

- **Cause:** `modules/compute_host/aws` set `volume_tags` on the EC2 instance. With that argument the AWS provider manages the tags of every volume attached to the instance, including the separately managed data volume. CloudTrail shows the OpenTofu provider deleting `KxSnapshot` from `vol-05b6476d966eb1c15` at 04:38 and 05:00 UTC on 27 Nov 2026, with the volume resource re-adding it at 04:51 in between. The volume's state still records the tag, so ordinary plans never showed the drift on the volume itself.
- **Fix (pushed, not applied):** the root volume tags move to `root_block_device.tags` and `volume_tags` is removed, so the instance only tags its own root volume.
- **Targeted plan** (targets: the instance, `aws_ebs_volume.data`, `aws_dlm_lifecycle_policy.data`): **0 to add, 2 to change, 0 to destroy**, nothing replaced.
  - The instance moves the same 7 tags from `volume_tags` to `root_block_device.tags`.
  - The data volume gets `KxSnapshot = kx-test`.
  - The DLM policy has no change.
- **Applying it:** apply that plan, then run `tofu plan -target=...aws_ebs_volume.data[0]` again. Removing `volume_tags` may make the provider delete those keys from the attached volumes, so a second volume-only apply may be needed to restore the data volume's tags. Then confirm a `kx-test-data` snapshot appears after the next 02:15 UTC run.
- **Snapshot storage cost:** the volume holds about 230 MB, with about 0.9 GB written per day (block writes since boot). 7 retained daily incremental snapshots come to roughly 0.3 to 6.5 GB, so **about USD 0.02 to 0.35 a month** at the eu-central-1 list price of USD 0.054 per GB-month. The lower end is likely, because Postgres rewrites the same blocks.

### Finding 1: label restored on 4 Dec (founder-approved, option B)

- **Applied:** at 2026-12-04 01:40:15 UTC, one `aws ec2 create-tags --resources vol-05b6476d966eb1c15 --tags Key=KxSnapshot,Value=kx-test`. Before tagging, the volume was confirmed as `kx-test-data` (`EnvTag=kx-test`, attached as `/dev/sdf` to `kx-test-host-0`). This matches what OpenTofu state already records, so it creates no drift. Nothing else changed: no OpenTofu apply, no change to the instance, and nothing in the live Clinic.
- **DLM targeting:** policy `policy-09083d83a8d8c678a` is ENABLED, targets `KxSnapshot=kx-test`, runs daily at 02:15 UTC and keeps 7 snapshots. The tag filter now matches exactly one volume, `vol-05b6476d966eb1c15`. **Proof:** the first policy snapshot, `snap-0acfb76aa0f6044bd`, started at 2026-12-04 02:41:51 UTC and completed. It carries the tags `aws:dlm:lifecycle-policy-id = policy-09083d83a8d8c678a` and `KxSnapshot = kx-test`, copied from the volume. DLM starts within one hour of the 02:15 slot.
- **New RPO for kx-test: up to 24 h from the EBS snapshots** (daily at 02:15 UTC, crash-consistent, restore tested at RTO 37 s in this drill), alongside the daily S3 dump at about 01:30 UTC. The two run 45 minutes apart, so combined the RPO stays about 24 h. Daily snapshots do not meet the 15-minute target set for payments; pilot and prod still need WAL archiving or managed point-in-time recovery.
- **Storage cost:** about USD 0.02 to 0.35 a month (7 incremental snapshots of a volume with about 230 MB used, at USD 0.054 per GB-month).
- **Caveat for the next reviewed apply:** the root-cause fix (root tags moved from `aws_instance.volume_tags` to `root_block_device.tags`, workspace `1845204a`) is pushed but NOT applied. When it is applied, removing `volume_tags` may make the provider delete those 7 keys (CostCenter, DataClass, Env, EnvTag, ManagedBy, Name, Project) from every attached volume, including the data volume. Immediately afterwards, run `tofu plan -target='module.stack.module.database_aws[0].aws_ebs_volume.data[0]'` and apply it if it shows only tag additions. Then check that `KxSnapshot` is still present. Until that apply happens, any apply that touches the instance with the OLD code would delete `KxSnapshot` again; the code on main is already fixed.

## Commands used (secrets and hosts omitted)

From a laptop with the kx-test AWS profile (region eu-central-1):

```bash
aws ec2 create-snapshot --volume-id vol-05b6476d966eb1c15 --description "ws4 DR drill, temporary, delete after drill" \
  --tag-specifications 'ResourceType=snapshot,Tags=[{Key=Purpose,Value=ws4-dr-drill},{Key=Temporary,Value=true},{Key=Env,Value=test}]'
aws ec2 wait snapshot-completed --snapshot-ids <snap>
aws ec2 create-volume --snapshot-id <snap> --availability-zone eu-central-1a --volume-type gp3 --tag-specifications '...Purpose=ws4-dr-drill...'
aws ec2 wait volume-available --volume-ids <vol>
aws ec2 attach-volume --volume-id <vol> --instance-id <kx-test-host-0> --device /dev/sdg
```

On the host, through `aws ssm send-command --document-name AWS-RunShellScript`:

```bash
mount /dev/<nvme device whose serial is the volume id> /mnt/kxdrill
docker run -d --name kx-drill-pg --network none -v /mnt/kxdrill/pgdata:/var/lib/postgresql/data \
  postgres:16-alpine postgres -c shared_buffers=64MB -c max_connections=20
docker exec kx-drill-pg pg_isready && docker exec kx-drill-pg psql -U postgres -Atc 'select 1'
# per database: total rows and tables (query_to_xml count over information_schema.tables), newest createdAt/updatedAt
# platform: select currency, count(*), sum("debitMinor"), sum("creditMinor"), sum("debitMinor")-sum("creditMinor") from "LedgerEntry" group by 1
#           unbalanced: group by "txId", currency having sum(debit) <> sum(credit); orphans: LedgerEntry left join LedgerTx
#           _prisma_migrations status; create extension amcheck; bt_index_check over every public btree index
docker rm -f kx-drill-pg; umount /mnt/kxdrill
```

Cleanup from the laptop:

```bash
aws ec2 detach-volume --volume-id <vol>; aws ec2 wait volume-available --volume-ids <vol>
aws ec2 delete-volume --volume-id <vol>; aws ec2 delete-snapshot --snapshot-id <snap>
aws ec2 describe-volumes --volume-ids <vol>        # InvalidVolume.NotFound
aws ec2 describe-snapshots --snapshot-ids <snap>   # InvalidSnapshot.NotFound
```
