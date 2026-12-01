# Operations, runbooks and cost

*Handbook 08 of 12. Status as of 1 Dec 2026. Deep documents: `../../infra/tofu/docs/RUNBOOK.md`, `../../infra/tofu/docs/COSTS.md`, `../environments/KX_TEST_COST_RIGHTSIZING_PLAN.md`, `../radiology/RAD_RUNBOOKS.md`, `../erx/ERX_SIGNING_RUNBOOK.md`, Clinic `Docs/runbooks/`.*

## Runbook index

| Topic | Where | Notes |
|---|---|---|
| OpenTofu first apply, day-to-day rules, access, secrets, deploy, smoke test, restore drill | `infra/tofu/docs/RUNBOOK.md` | One person applies at a time; never apply from CI for pilot or prod; a plan that replaces `aws_instance`, a data volume, a database or a state bucket is a stop sign |
| kx-test deploy history | `infra/tofu/docs/DEPLOY_LOG.md` | Chronological; nothing here is production |
| Restore drill on the host | `infra/tofu/deploy/host/kx-restore-drill.md` | Small data; not an RTO |
| Clinic runbooks (ETA rejection history, PDPC breach, backup and restore, outbox lag, settlement, WhatsApp delivery, flag snapshot) | Clinic repo `Docs/runbooks/` | Referenced by code and tests; do not rename |
| Radiology runbooks | `../radiology/RAD_RUNBOOKS.md` | Checked by a repo test |
| eRx signing: enable order, key rotation, rollback | `../erx/ERX_SIGNING_RUNBOOK.md` | All flags OFF; no key exists |
| Integration go-live | `kiorex-platform/Docs/INTEGRATION_GO_LIVE_RUNBOOK.md` | Per provider, staging first |

## Day-to-day rules

- Access to hosts is by Session Manager (AWS) or console VNC (Huawei); no SSH rule is open.
- Logs: `docker compose -p kx-<env> logs --since 1h <service>` from `/opt/kx/releases/current`.
- Take DB dumps before every deploy; take an RDS snapshot before a Clinic deploy with migrations.
- Tests use private databases and private ports, never the shared dev databases; never use ports 3000, 5173, 5175, 3020, 5190, 5191.

## Monthly cost (estimates, not quotes; USD)

Basis: eu-central-1 list prices recalled by the author, 730 h, on-demand, low traffic. Verify in the AWS Pricing Calculator and, after one month, in Billing (tag `EnvTag`).

```mermaid
xychart-beta
  title "Estimated monthly cost by environment (USD)"
  x-axis ["kx-test (AWS)", "kx-pilot (AWS)", "kx-pro AWS fallback"]
  y-axis "USD per month" 0 --> 350
  bar [45, 95, 320]
```

kx-pro on Huawei is **not priced**; use the Huawei calculator for the chosen region and flavors.

### kx-test breakdown (about 45, range 42 to 52)

```mermaid
pie showData
  title kx-test monthly estimate (USD)
  "EC2 t4g.medium" : 28
  "Disks and snapshots" : 5.8
  "Elastic IP" : 3.7
  "Secrets Manager" : 2.4
  "CloudFront, S3, ECR, Route 53, other" : 5
```

The live Clinic account adds its own costs (RDS, App Runner, three interface endpoints at about 44, a NAT instance for egress). The right-sizing plan (30 Nov 2026) proposes, **not applied**: Step A, RDS Multi-AZ off (about 13 saved) after a snapshot and restore check; Step B, endpoints cut to one subnet (about 22) or removed after giving the database subnets a NAT route. Each step needs the founder's go-ahead. For Huawei Egypt none of this applies.

## Service health and SLOs

Measured locally (Gate F): API at 100 virtual users P95 84 ms, 0% failed; at 1,000 on one process 31% connection errors (not passed). Lab has `GET /ops/slo`. Real-environment restore, RTO and RPO, scaled load and failover are **not demonstrated**. See handbook 10.

## Ops console

The Ops console (Kiorex and Kiorly editions) holds the Integrations Control Center, commission policy, MFA policy, market launch and plan prices with a second approver. Two-person approval applies to every sensitive change.
