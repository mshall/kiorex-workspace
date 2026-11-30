# kx-test AWS cost right-sizing plan (30 Nov 2026)

Status: PLAN ONLY. Nothing applied. Needs the founder's explicit go-ahead per step. Dr Ahmed's live Clinic data must stay intact.

## Facts found (read-only, account 990597228737, eu-central-1)
- kx-test platform host: one t4g.medium, Postgres in a container on its own encrypted volume, no WAF, CloudFront PriceClass_100, $60 budget. Already minimal. No change proposed.
- Clinic stack (live): RDS db.t4g.micro, Multi-AZ ON (1a primary, 1b standby), 20 GB, encrypted, deletion protection ON, 35-day automated backups (daily snapshots exist, latest 29 Nov 23:15 UTC), no performance insights.
- Clinic VPC: three interface endpoints (KMS, STS, Secrets Manager), each in 2 subnets (about $44 a month by estimate), plus an S3 gateway endpoint (free). A t4g.nano NAT instance carries internet egress for some subnets.
- The seed Lambda runs in the two Database subnets, whose route tables have NO default route (no NAT). Those subnets reach KMS, Secrets Manager and STS only through the interface endpoints. App Runner uses a VPC connector in the Public subnets.

## Step A: RDS Multi-AZ off (est. saves about $13 a month)
Data-safety checks BEFORE:
1. Take a manual snapshot, wait for `available`, and record its id.
2. Confirm the latest automated backup and `LatestRestorableTime` are within the last day.
3. Restore the snapshot into a throwaway instance, compare row counts of key tables (tenants, patients, encounters, invoices) with live, then delete the throwaway.
4. Pick the maintenance window (Mon 21:24 UTC is the configured window) or an off-hours slot agreed with Dr Ahmed.
Change: set `multiAz: false` in the Clinic CDK stack (or `ModifyDBInstance` with `MultiAZ=false`, apply in the window). Expect seconds to a few minutes of reduced availability at most; no data copy. Keep backups at 35 days and deletion protection ON.
AFTER: health check `/api/v1/health/ready`, the same row counts, a login and a read of one patient chart by the founder.
Rollback: set Multi-AZ true again (RDS rebuilds the standby; no data loss).
Trade-off: no standby, so an AZ failure means restore-from-backup downtime. Acceptable for test; re-enable for the Egypt launch.

## Step B: interface VPC endpoints (est. up to $44 a month, NOT safe to remove yet)
Finding: the seed Lambda sits in subnets with no NAT route, so removing the endpoints would break it, and anything else in those subnets that calls KMS, Secrets Manager or STS.
Safe options, in order:
1. Cheapest and safe: keep the endpoints but cut each to ONE subnet (about half the cost, about $22 saved). Pin the Lambda to the single remaining zone.
2. Larger saving: give the Database subnets a route to the existing NAT instance, then delete the endpoints. This needs a short test: invoke the seed Lambda in dry-run mode and confirm the API still reads secrets.
Data-safety checks BEFORE: list every function and service in the VPC (Lambda, App Runner connector, any RDS proxy) and what it calls; confirm none runs inside a request path that would fail; do the change in a window; keep the endpoint definitions in code so they can be recreated in minutes.
AFTER: invoke the seed Lambda with a no-op payload, call the API readiness endpoint, confirm secrets and KMS calls succeed.
Rollback: recreate the endpoints from the stack.

## Step C: other cheap review items (no data risk)
- Two Elastic IPs are attached to running hosts (about $3.6 a month each since the 2024 IPv4 pricing); keep unless a host is retired.
- App Runner `kiorly-api-nagement` is the old Clinic API host; confirm whether it can idle at minimum size.
- Tag budget: needs the EnvTag cost allocation tag activated once in Billing (founder step).

## Order and gates
A first (low risk), then B option 1, then B option 2 only after a clean B-option-1 week. Each step: founder says go, I run checks, then apply, then verify, then report. No change to Dr Ahmed's data or schema at any step.
For Huawei (Egypt launch) none of this applies; that stack is the full architecture.
