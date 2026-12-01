# Environments and deployment

*Handbook 04 of 12. Status as of 1 Dec 2026. Deep documents: `../environments/ENVIRONMENTS.md`, `../environments/SERVICE_URL_REGISTRY.md`, `../../infra/tofu/README.md`, `../../infra/tofu/docs/RUNBOOK.md`, `../../infra/tofu/docs/DEPLOY_LOG.md`.*

## The three environments

| Environment | Purpose | Hosting | State |
|---|---|---|---|
| **kx-test** (`test`) | Real data at small scale (the real pilot clinic plus tagged dummy data) | AWS, eu-central-1 | **Running.** OpenTofu applied 27 Nov 2026; releases 27 Nov and 1 Dec |
| **kx-pilot** (`pilot`) | Bigger-scale rehearsal | Provider-switchable | Code only; nothing applied |
| **kx-pro** (`prod`) | Major release for Egypt | **Initial decision: Huawei Cloud (Egypt data residency)** | Not provisioned; region availability and CBE rules to be verified |

**Promotion rule (founder).** Before moving test to pilot or pilot to prod, **ask** whether to carry the previous environment over (identities, organisations, patients, bookings) or keep them separate. Passport has `IDENTITY_PROMOTION_MODE=ask|carry|separate`.

## Deployment: AWS kx-test and Huawei Egypt

```mermaid
flowchart TB
  subgraph DNS["DNS (founder edits registrars)"]
    Z1["test.kiorex.com<br/>Route 53 child zone"]
    Z2["test.kiorly.com<br/>Route 53 child zone"]
  end
  subgraph AWS["AWS eu-central-1 : kx-test (applied)"]
    CF["CloudFront: 8 distributions"]
    HOST["EC2 t4g.medium host<br/>platform, Passport, Pharmacy, Lab containers<br/>private Postgres container"]
    S3["S3 sites, backups"]
    ECR["ECR images"]
    SM["Secrets Manager<br/>(values never in git)"]
    CLI["Live Clinic: App Runner + RDS<br/>(CDK, outside OpenTofu)"]
  end
  subgraph HW["Huawei Cloud Egypt : kx-pro (decision, NOT provisioned)"]
    HWX["Same OpenTofu modules,<br/>provider switch aws|huawei<br/>code only syntax-validated"]
  end
  Z1 --> CF
  Z2 --> CF
  CF --> HOST
  CF --> CLI
  HOST --> S3
  ECR --> HOST
  SM --> HOST
  AWS -. "promotion: ask carry-over or separate" .-> HW
```

## How a release reaches kx-test

```mermaid
sequenceDiagram
  autonumber
  participant Dev as Engineer
  participant GH as GitHub
  participant ECR as ECR
  participant H as kx-test host
  Dev->>GH: push (non-Clinic repos do not deploy)
  Dev->>ECR: build and push images (founder-approved release)
  Dev->>H: take DB dumps first (/srv/kx/backups)
  Dev->>H: deploy.sh test
  H->>H: migrations (additive), health checks
  Note over H: rollback by deploy.sh test --rollback is UNPROVEN
```

Clinic is different: **a push to `main` deploys to AWS automatically**. Clinic changes go to both `kiorex` and `main`; commits to `main` carry `[skip ci]` unless a deploy is intended, and must not change ports, CI workflows or infra files. Take an RDS snapshot before a Clinic deploy that has migrations.

## Deployed state (1 Dec 2026, as reported)

| Component | Version |
|---|---|
| Clinic (live) | `aa197ff5`, smoke test passed, migrations additive |
| kx-test platform | `6d0e4ac` |
| kx-test Pharmacy | `1a64da1` |
| kx-test Lab | `ea0f5c9` |
| Passport | `65305c1c` (release `20261201T094240Z-e877a26b` earlier that day) |

Pharmacy, Lab and the platform have never been deployed through their own `deploy.yml` (it would create new paid infrastructure and waits for the founder).

## Drills and what they show

| Drill | Result | Meaning |
|---|---|---|
| Restore of pharmacy, lab and platform dumps on the kx-test host | 3.0 s, 5.0 s, 6.3 s, no errors | Small data; **not an RTO** |
| `deploy.sh test --rollback` | Reported success but host stayed on new tags | Rollback **unproven**; investigate before relying on it |
| Local DB-tier drill (100 to 10,000 orgs) | Zero duplicate postings; restore 0.69 s to 4.93 s | Real but local and synthetic |

## Do not touch

The Clinic RDS and the one-zone VPC endpoints (out of band, outside OpenTofu); the real pilot clinic's live data; the pilot clinic's prescriber gate rollout and the Passport MFA switch (founder only). No `tofu apply` without the founder's say-so.
