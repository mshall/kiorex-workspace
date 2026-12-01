# Environments, domains and routing: strategy, configuration standard, DNS, pilot

Environment promotion, naming, configuration and DNS. Service URLs: `SERVICE_URL_REGISTRY.md`. Cost: `environments/KX_TEST_COST_RIGHTSIZING_PLAN.md`.

> Consolidated 1 Dec 2026 from 5 documents (see `_docs/DOC_MAP.md`). Status labels in each part are unchanged; the earlier files stay in git history.

## Contents of this document

1. Environment strategy (kx-test, kx-pilot, kx-pro)
2. Pilot environment strategy (kx-pilot)
3. Environment configuration standard
4. DNS and domain architecture
5. International domain routing

---

## Environment strategy (kx-test, kx-pilot, kx-pro)

_Former file: `_docs/environments/ENVIRONMENT_STRATEGY.md`_

Written 27 Nov 2026 as part of ADR-059 (`../adr/ADR-059-unified-environment-dns-subdomain-and-domain-routing.md`, Proposed). Source brief: `../briefs/ENV_DOMAIN_STANDARD_BRIEF.md`. Nothing in this document is deployed; no DNS, certificate, AWS or CI change was made. Hostnames are NOT repeated here as a source of truth: the canonical list is `../registry/service-url-registry.yaml` (run `node _docs/registry/validate-registry.mjs --print`). Sibling documents: `ENVIRONMENTS.md`, `SERVICE_URL_REGISTRY.md`, `ENVIRONMENTS.md`, `ENVIRONMENTS.md`, `ENVIRONMENTS.md`.

### 1. Environment catalogue

| Id | Founder tag | DNS label | Meaning | Data plane | Data class | Provisioned now |
|---|---|---|---|---|---|---|
| `dev` | kx-dev | `dev` | developer and CI integration | dev | synthetic only | No (reserved name) |
| `test` | **kx-test** | `test` | on-the-ground testing with a few pharmacies, labs and clinics; QA and end-to-end over AWS | test | synthetic, plus one designated real organisation (Dr Ahmed Shall, Clinic only) | **Yes: the live Clinic already exists** |
| `staging` | kx-staging | `staging` | UAT, performance, release validation | staging | synthetic only | No (reserved name) |
| `pilot` | **kx-pilot** | `pilot` | controlled onboarding of real customers, larger cohort | **prod** | real | Not yet |
| `prod` | **kx-pro** | (none) | public commercial operation | prod | real | Not yet |

Rules that follow from the table:
- The tag is the human and cloud-tag name (`EnvTag=kx-test`); the id is what appears in code (`KX_ENV=test`) and DNS. Mapping is one to one and lives in the registry (`environments[]`).
- `pilot` and `prod` share a data plane (same databases, same IdP, same encryption keys). Pilot is a hostname set and a tenant cohort, not a second stack. Why: `ENVIRONMENTS.md`.
- `dev` and `staging` follow the same pattern when they are ever needed; the validator already checks their names. Do not provision them until a concrete need exists (cost).
- Egypt is the only live market. Country is configuration, not environment (`ENVIRONMENTS.md`).

### 2. Architecture

```mermaid
flowchart LR
  subgraph Registrars["Registrars (founder edits records)"]
    R1["domain.com / namecheap.com<br/>kiorex.com, kiorly.com"]
  end
  R1 -- "NS delegation: test.* now,<br/>apex domains before pilot" --> R53
  subgraph R53["Route 53 (public hosted zones)"]
    Z1["test.kiorex.com / test.kiorly.com"]
    Z2["kiorex.com / kiorly.com (prod and pilot)"]
  end
  Z1 --> CFT["CloudFront per host<br/>ACM cert per environment (us-east-1)"]
  Z2 --> CFP["CloudFront + WAF per host"]
  CFT --> TEST["test plane<br/>AWS 990597228737 eu-central-1<br/>Clinic live, others per AWS_DEV_ENV_PLAN"]
  CFP --> PROD["prod plane (pilot + prod)<br/>separate AWS account (HB05)<br/>one IdP, one set of databases"]
```

```mermaid
flowchart TB
  P["passport.kiorex.com (prod issuer)"]
  PT["passport.test.kiorex.com (test issuer)"]
  subgraph prodplane["prod plane"]
    PILOT["*.pilot.* hostnames<br/>tenant cohort = pilot"]
    PROD["*.kiorex.com / *.kiorly.com"]
  end
  subgraph testplane["test plane"]
    T["*.test.*"]
  end
  PILOT -->|"OIDC issuer = prod"| P
  PROD -->|"OIDC issuer"| P
  T -->|"OIDC issuer"| PT
```

Walk-through of one booking in kx-test: patient browser at `test.kiorex.com` signs in at `passport.test.kiorex.com`, the platform API (`api.test.kiorex.com`) calls the Clinic (`clinics.test.kiorly.com` today the CloudFront default host) with HMAC, the Clinic returns events by signed webhook to `webhooks.test.kiorex.com`. Every one of those names is generated from the registry; none is typed into code.

### 3. Hostnames per environment

Registry-derived (83 names in total across five environments, 17 in test, 17 in pilot, 21 in prod, 14 each in dev and staging). Summary of roles (full table in `SERVICE_URL_REGISTRY.md`):

| Domain | Roles in every environment | Production-only shared |
|---|---|---|
| kiorex.com | marketplace (apex of the environment), `api`, `admin`, `passport`, `ai` (no DNS), `webhooks`, `cdn`, `book` (widget) | `developers`, `docs`, `status`, `support` |
| kiorly.com | marketing (apex), `app` (Kiorly Home), `clinics`, `pharmacies`, `labs`, `admin`, `api`, `nurse` (alias of `clinics`) | none |
| kiorly.link | reserved short links (open decision) | none |

AI and other internal services get no public DNS record: they are reachable only through the authenticated `api` gateway or private service discovery (`kiorex.ai` has `dns: none`, enforced by the validator).

### 4. Environment rules

| Rule | dev, staging | test | pilot | prod |
|---|---|---|---|---|
| Real patient data | never | only the designated organisation, see section 5 | yes (production controls) | yes |
| Providers | all mock | mock by default; real mode only per `INTEGRATION_MODES` approval, one at a time | per go-live runbook | per go-live runbook |
| Sign-up | closed | invitation only | invitation only, tenant cohort flag | open per product rules |
| Search indexing | `noindex` plus auth | `noindex` plus auth | `noindex` until general availability | indexable (SEO) |
| Backups, Multi-AZ, WAF, alarms | none | per cost plan | production grade (KX-21 HB01 to HB09) | production grade |
| Deploy approval | automatic | founder presses the button | required reviewers (GitHub Environment `pilot`) | required reviewers (GitHub Environment `prod`) |
| Cookie scope | host-only | host-only | host-only | host-only |
| Secrets | `/{product}/dev/*` | `/{product}/test/*` | `/{product}/prod/*` (shared with prod: same plane) | `/{product}/prod/*` |

### 5. kx-test is not purely synthetic (honest note)

The live Clinic at `https://d92iz83i79c05.cloudfront.net/` holds a real organisation (Dr Ahmed Shall Group, AWS plan section 1 and `LAUNCH_PREPARATION_GUIDE.md` row 9.2) in a Multi-AZ RDS with 35-day backups and deletion protection. The founder wants it to keep working and to be the heart of kx-test. The standard's rule is "no real patient data in non-production". Resolution used here: kx-test is registered with `data_class: synthetic-plus-designated-real-org`, which is a **declared exception, not a loophole**:
- it covers exactly one organisation, held only in the Clinic database that already has production-grade protection; no other product database and no shared RDS may hold real patient data;
- real staff identities in kx-test Passport are personal data too; the AWS DEV plan puts the Passport database in a public, SSL-only, password-protected shared RDS (plan decision D2). That is not acceptable for real identities. Either move the Passport test database to the private network (an estimated USD 4 to 6 per month for a NAT instance, USD 33 or more for a NAT gateway, verify) or keep real staff off the kx-test Passport and sign them in with the Clinic's own login until pilot;
- counsel must say whether this fits the Egyptian regime before more real clinics or any real patient are added to kx-test. Until then: ask the clinic to keep test visits to people who know it is a trial. This document gives no legal conclusion;
- the long-term answer is `ENVIRONMENTS.md`: real, growing numbers of clinics belong in pilot, not test.

### 6. AWS accounts, naming, tags

- Today there is one usable account, `990597228737` (eu-central-1): it holds the live Clinic and, per the AWS DEV plan, would hold the other products' test stacks (plan decision D1). Pilot and prod belong in a separate production account (KX-21 HB05 "production account", `terraform.tfvars` placeholder `REPLACE_WITH_PROD_ACCOUNT_ID`).
- Resource names: `kx-<env>-<product>` (for example `kx-test-passport`) for everything new. The existing CDK stack name `kiorly-clinics-management` is not renamed (a CloudFormation rename replaces the stack and its database). The AWS plan's `kxdev-` prefix and `Env=dev` tag become `kx-test-` and `Env=test`, `EnvTag=kx-test`.
- Mandatory tags: `Env` (id), `EnvTag` (founder tag), `Product`, `ManagedBy` (`opentofu` or `cdk`), `CostCenter`. Existing OpenTofu already tags `Env`, `Product`, `ManagedBy`.
- Secrets Manager paths follow the existing convention `/{product}/{env}/{purpose}` (launch guide 3.5); a pilot stack reads `/…/prod/…` because it is the prod plane.

### 7. CI/CD, promotion and rollback

- Workflows today (all manual or `[skip ci]`-guarded except the Clinic `main` push deploy): per product `ci.yml`, `deploy.yml` (GitHub Environment `staging`), `drift.yml`, `infra-plan.yml`, `release.yml`; Clinic additionally `deploy-aws.yml` (push to `main`), `deploy-aws-kiorex.yml` (manual), `deploy.yml`.
- Target: GitHub Environments named `test`, `pilot`, `prod` (rename `staging` where used; add required reviewers on `pilot` and `prod`). OIDC role per environment; `GitHubAction-AssumeRole` (AdministratorAccess) is acceptable for kx-test only (AWS plan finding 1) and must be replaced by least-privilege roles before pilot.
- Promotion: build one immutable image and one web build per commit; promote the **same digest** test -> pilot -> prod. Environment differences are configuration only, generated from the registry (`ENVIRONMENTS.md`). Web bundles that bake URLs at build time (`VITE_*`, `EXPO_PUBLIC_*`) are rebuilt per environment from the same commit; that is the one place the artefact differs, so the build records the registry hash.
- Environment-specific integration test: after every deploy a smoke job calls the generated health and `/.well-known/openid-configuration` URLs and checks that `issuer` equals the registry issuer; the existing Clinic smoke script (`scripts/cicd-post-deploy-smoke.sh`) is the model.
- Rollback: App Runner and CloudFront keep the previous revision; database migrations are forward only, so a rollback after a migration needs the dry-run doc steps (`CLINIC_FIRST_DEPLOY_DRYRUN.md`). DNS rollback is a registry revert plus re-run; TTL for non-apex records is kept at 300 seconds until a host is stable.
- Terraform/OpenTofu: the existing `infra/tofu` layout (`live/<env>/<region>/<stack>`, state in S3 with KMS encryption) already encodes `staging` and `prod`. Add `live/test` for the test child zones and certificates; keep `staging` reserved. Kubernetes is not used and not planned; the standard stays container-on-App-Runner and provider-agnostic through the existing cloud-neutral module contracts (ADR-028).

### 8. Conflicts and gaps

| # | Finding | Evidence | Resolution in this standard |
|---|---|---|---|
| C1 | ADR-038 host table differs from the founder pattern (`account.` vs `passport.`, `clinic.` vs `clinics.`, `pharmacy.`/`lab.` vs plural, `api.<product>.` vs one `api.`, `www.kiorly.com` Home vs `app.`) | `kiorex-account/config/domains.json`, `Docs/DOMAINS.md`, `idp.json` | Registry supersedes the host table; `domains.json` is regenerated from it. Sign-in design of ADR-038 is unchanged |
| C2 | Live Clinic URL is a random CloudFront name; Passport clients, CORS and webhooks need stable hosts | AWS plan section 3.6 | Custom domain added to the same distribution; `cloudfront.net` kept as `legacy_hosts` forever until the founder retires it |
| C3 | Two-pass bootstrap and SSM `/kxdev/url/*` registry exist only because hostnames are random | AWS plan section 3.6, 5.4 | Hostnames known up front from the registry; both removed from the plan (banner added to the plan) |
| C4 | `book.kiorex.com` widget host and `kiorly.link` are not in the founder brief | ADR-040, ADR-044, `domains.json` | Kept in the registry as non-core with `book.<env>.kiorex.com`; founder confirmation open |
| C5 | `ops.kiorex.com` used for the Ops console | platform `.env.example` | Renamed to `admin.<env>.kiorex.com` (brief) |
| C6 | Kiorly `admin.*` and a Kiorly marketing site do not exist as code | KX-19 open question | Names reserved (`status: reserved`) |
| C7 | Clinic detects the Nurse edition by host `nurse.kiorly.com` | `clinics-management/apps/web/src/lib/edition.ts`, `apps/api/src/nurse/nurse-edition.ts` | `nurse` stays a registry alias of `clinics`; later detect edition from the organisation, not the host |
| C8 | Staff app universal-link host is `www.kiorly.com` in `app.config.ts` and `deepLink.ts` | `kiorly/app.config.ts:24`, `src/lib/deepLink.ts:26` | Move to `app.<env>.kiorly.com` before the first store build (associated domains are compile time) |
| C9 | The IdP in use is the dev IdP (`dev-idp`, refuses `NODE_ENV=production`); production IdP choice open | `kiorex-account/apps/dev-idp/src/public-mode.ts`, handoff section 7 | Gap G-IDP: kx-test identities may not survive into pilot; decide before pilot |
| C10 | Clinic API `enableCors({ origin: true })` reflects any Origin | `clinics-management/apps/api/src/main.ts:55` | Acceptable only because it is bearer-token with no cookies; replace by the registry-generated allow-list before pilot |
| C11 | AWS plan puts real-capable databases in a public SSL-only RDS | AWS plan D2 | Not for real identities (section 5) |
| C12 | `*.kiorex.com` cannot cover `api.test.kiorex.com` | brief section 9 | Per-environment certificates, enforced by the validator |
| C13 | Pilot clients on `passport.pilot.kiorex.com` would break the "no account migration" goal because the issuer string is part of every token and subject | OIDC | Pilot uses the production issuer (`oidc.issuer_env.pilot: prod`) |
| C14 | The Passport back-channel production URIs are `TODO_NEEDS_HUMAN` in `idp.json` | `idp.json:131,166,184` | Generated from the registry (`--emit redirects`) |
| C15 | Event type identifiers `https://schemas.kiorex.com/event/...` look like hosts | `packages/backchannel`, contracts | They are immutable identifiers and must never be changed or resolved; the scan ignores `schemas.*`. No DNS record is needed |

### 9. Required future changes by repository (none made here)

| Repo | Change |
|---|---|
| `kiorex-account` | Generate `config/domains.json`, the client blocks of `config/idp.json` and `config/app-links/*` from the registry (a build step reading the YAML); add `pilot` as an environment that resolves to the prod issuer; replace `account.kiorex.com` literals (`scim.ts:149`) and the `www.kiorex.com` default (`kiorly-home/src/App.tsx:15`) with configuration; `__Host-` cookie prefix on Passport sessions; set Passport `ISSUER` per environment; production IdP decision |
| `kiorex-platform` | Replace production default hosts in code with required configuration: `common/config.ts` (`PUBLIC_APP_URL`, `RX_VERIFY_BASE_URL`), `growth/config/growth-defaults.ts` (canonical, embed and CDN hosts, `kiorly.link`), `referral-code.ts`, `campaign.service.ts`, `campaigns-public.controller.ts`, `site.config.ts`, `widget.config.ts`, `widget-policy.service.ts`, `link-landing.controller.ts`, `wa-templates.ts`, `UtmBuilder.tsx`, `LandingPage.tsx`; mobile `APP_LINK_HOST_DEFAULT`, `deepLink.ts` default list; `ops.kiorex.com` in `.env.example`; CORS from the generated list; noindex header switch from `KX_ENV` |
| `clinics-management` | Add the custom domain to the existing CloudFront distribution via the CDK stack (the stack has no domain input today; `infra/tofu` has `domain`, `zone_name`, `nurse_domain`); Nurse edition host detection to configuration; `nurse-edition.ts`, `pay-collections.service.ts`, `growth-referral.service.ts`, `widget-settings.ts` host literals to configuration; replace reflected CORS by allow-list; push to `main` carries `[skip ci]` until the founder approves the deploy |
| `kiorly-pharmacy`, `kiorly-lab` | Configuration-only: `CORS_ORIGINS`, `OIDC_ISSUER`, `KIORLY_HOME_ORIGINS`, `WEB_APP_URL` or `PUBLIC_BASE_URL` per environment from the registry; no host literals found in runtime code; email domain and webhook URLs from the registry |
| `kiorly` (staff app) | Universal-link host `app.<env>.kiorly.com`; non-production bundle id suffix and scheme (`com.kiorly.app.test`, `kiorly-test`) so a test build cannot claim production links; `EXPO_PUBLIC_*` from the registry in EAS profiles |
| `kiorex-contracts`, `kiorex-pay-contract` | No hosts to change. Keep `schemas.kiorex.com` identifiers frozen; document in contracts README that hosts are consumer configuration |
| workspace | Registry and validator live here (done); CI job that runs `validate-registry.mjs --strict` once the repositories are clean; generators for the per-repo config files |

### 10. Cost, sequence and approvals

**Cost (estimates, verify in the AWS billing console).** Domain layer for kx-test: two Route 53 child zones about USD 1 per month, queries a few cents, ACM free, CloudFront aliases free, CloudFront Functions free tier: about USD 1 to 3 per month in total. The environment itself is unchanged from `AWS_DEV_ENV_PLAN.md` (about USD 80 to 105 per month, USD 45 to 65 if App Runner is paused outside working hours). A NAT instance for a private Passport database adds an estimated USD 4 to 6 per month. Pilot and prod costs (WAF about USD 5 to 10 per web ACL, Multi-AZ RDS, KMS keys, a second AWS account) follow KX-21 and are not changed by this ADR; they start only at pilot. Egypt-first cost levers kept: CloudFront price class 100, one region (Frankfurt), no `dev` or `staging` stacks, no per-country subdomains, no separate API hosts per product.

**Recommended sequence (each step is independent and reversible):**
1. Founder signs ADR-059 (or amends it) and answers the open items (section 11).
2. Registry stays canonical; repositories add the generator and read-only validation in CI. No infra yet.
3. Create the two Route 53 child zones for `test` (OpenTofu `live/test`, plan only); founder adds two NS record sets at the registrars. No production record changes.
4. Request ACM certificates for `test.kiorly.com` + `*.test.kiorly.com` and the same for kiorex (DNS validation CNAMEs live in the child zones, so no further registrar edits).
5. Add `clinics.test.kiorly.com` as an alternate domain name to the existing Clinic distribution. The cloudfront.net URL keeps working at every moment.
6. Stand up the other kx-test products from the AWS plan using the registry names; Passport at `passport.test.kiorex.com`.
7. Real organisation moves its bookmark to `clinics.test.kiorly.com`; nothing breaks if it does not.
8. Before pilot: decide production IdP, create the production AWS account, delegate the full apex zones, issue production and pilot certificates, WAF, backups, then the pilot hostnames.
9. GA: switch pilot customers to canonical URLs per `ENVIRONMENTS.md`.

**Actions that need the founder's explicit approval (nothing was done):** (a) DNS records at domain.com and namecheap.com (NS delegation of `test`, later apex NS, DS for DNSSEC, mail records untouched); (b) requesting ACM certificates; (c) creating Route 53 zones and any provisioning, including the other products' kx-test stack and a private-network RDS; (d) adding the alternate domain name to the live Clinic distribution (a CDK or console change on the live stack, and a push to Clinic `main` deploys); (e) every deploy; (f) retiring any legacy host; (g) the pilot data-handling decision; (h) the production AWS account; (i) counsel review for real data in kx-test.

### 11. Decisions the founder owes

1. Sign or amend ADR-059.
2. `app.kiorly.com` = Kiorly Home (recommended) or clinic alias.
3. Keep `book.*` and `kiorly.link`.
4. Real identities in kx-test Passport: private network (recommended, small cost) or keep real staff off kx-test Passport.
5. Production IdP choice before pilot.
6. Counsel position on the designated real organisation in kx-test.

---

## Pilot environment strategy (kx-pilot)

_Former file: `_docs/environments/PILOT_ENVIRONMENT_STRATEGY.md`_

ADR-059 (Proposed). Hostnames: `../registry/service-url-registry.yaml` (environment `pilot`, `plane: prod`). Nothing here is built or deployed.

### 1. What pilot is

Founder brief: pilot is a controlled production release for real customers, in larger numbers than kx-test, that must later become public production **without data migration, account re-creation or disruption**. Production-grade infrastructure, security, encryption, tenant-level access restrictions, invitation-based onboarding, tenant-level flags, release cohorts, production-grade backups and DR, full observability and audit logging, and separate pilot analytics.

Design that satisfies this with the least moving parts: **pilot is a hostname set plus a tenant cohort on the production plane, not a second stack.**

| Concern | Pilot | Why |
|---|---|---|
| Databases, object storage, KMS keys, backups | the production ones | A second copy would make pilot to production a data migration |
| Identity provider | `https://passport.kiorex.com` (the production issuer) | The issuer string is inside every token and every subject; a different pilot issuer means every pilot person is a different account |
| Hostnames | `*.pilot.kiorex.com`, `*.pilot.kiorly.com` served by the same distributions and services as production (alternate domain names), with their own ACM certificate | Pilot names can be retired without touching the production certificate |
| Who can sign in | invitation-only; tenant cohort `pilot` required (gap G-COHORT) | "Controlled release" |
| Release | feature flags per tenant and cohort (ADR-023 mechanism; super admin owns every flag; maker-checker) | "Release cohorts", no new mechanism needed except the cohort attribute |
| Indexing | `noindex` and edge gate until general availability | Real people but not public |
| Analytics | events carry `cohort=pilot`; separate dashboard; k >= 10 floors and no PHI in growth events stay (handoff rule 10) | "Separate pilot analytics" |
| Observability and audit | the production alarms, dashboards and audit logs, filterable by cohort | one pipeline to trust |
| Money | real-money modes stay blocked until counsel sign-off is recorded per market (never marked approved on the founder's behalf) | hard rule, unchanged |

### 2. Transition: pilot URLs to canonical production URLs

Goal: the pilot customer notices nothing except a new address. Everything below is reversible until the pilot hostnames are retired.

**Before pilot starts (so the transition is trivial later)**
1. Register the production redirect URIs in the same Passport clients from day one (the registry already emits pilot and prod URIs together for the production issuer). No client change at cutover.
2. Mobile apps shipped to the stores always use the canonical production hosts and the production issuer; pilot customers are recognised by cohort, not by host. Then no app update is needed at cutover and universal links are never associated with `*.pilot.*` hosts.
3. Every outgoing link (WhatsApp, e-mail, SMS, calendar, booking links) is built from the configured public base URL of the environment (`ENVIRONMENTS.md`), never typed. Calendar UIDs (`<id>@kiorex.com`) are identifiers and are never changed.
4. Partners and providers integrate against `api.pilot.*` and `webhooks.pilot.*` only as long as the founder wants them to; give them the canonical names from the start where possible.

**Cutover runbook (about one working day, outside clinic hours)**
1. Lower TTL of the pilot and canonical records to 300 seconds seven days earlier.
2. Open the canonical hosts for pilot tenants (they already serve the same plane; pilot tenants are allowed because the cohort gate is lifted for general availability, or kept on for a staged release).
3. **Web pages:** configure `pilot.*` web hosts (`pilot.kiorex.com`, `clinics.pilot.kiorly.com`, `app.pilot.kiorly.com`, ...) to answer **301 Moved Permanently** for GET and HEAD to the same path on the canonical host (CloudFront Function, toggle without a deploy). Bookmarks and old links keep working; search engines never saw them (`noindex`). Keep the redirect at least 12 months.
4. **Authentication:** nothing to migrate. Passport sessions live on `passport.kiorex.com` and are untouched; a user landing on a canonical host with no host-only session cookie does one silent authorization-code round trip (a redirect, no password) and is signed in. Session cookies are host-only by design, so they cannot be carried across hosts: this single redirect is the only visible effect. Refresh tokens and subjects are unchanged because the issuer is unchanged.
5. **APIs and webhooks (do not redirect):** POST bodies and signed requests do not survive redirects reliably. `api.pilot.*` and `webhooks.pilot.*` keep serving as full aliases of the canonical services for a published deprecation window (recommended six months minimum) and answer every response with `Deprecation` and `Sunset` headers (RFC 9745 and RFC 8594) naming the canonical host. Before the window ends, a report lists which partners still call the pilot names. **To verify before pilot:** that the HMAC canonical string of signed partner requests does not include the Host header; if it does, both hosts must be accepted.
6. **OIDC:** unchanged. After the retirement of the pilot hostnames, remove the pilot redirect URIs from the clients (the registry output shrinks; the validator keeps it consistent).
7. **Cohort:** tenants leave the `pilot` cohort when their flags are promoted; analytics keep the `pilot` tag in history.
8. **Verification:** row counts and checksums are unchanged because nothing was moved (there is no migration job to run); smoke tests run against both host families; the issuer discovery document is identical.
9. **Rollback:** turn the redirect function off; pilot hosts serve again. No data step to undo.
10. **Retire:** after the window, remove the alternate domain names and the pilot certificate, delete the pilot records (the registry marks the environment `retired`; DNS removal is a founder-approved change).

### 3. The tension: "pilot = production-grade with real patient data" versus "no real patient data outside production"

The two statements pull apart:
- The founder brief (section 7 and section 3) says pilot onboards real provider and patient accounts, and also says there must be no real patient data in non-production environments.
- The repository's practice is that only the production environment carries real data: KX-21 makes staging synthetic, the AWS DEV plan builds a public-RDS, synthetic-data-only test stack, and handoff rule 7 holds every deploy.
- Reality today contradicts the rule in the other direction: the live Clinic in kx-test already holds a real organisation (Dr Ahmed Shall), with real staff and possibly real patients, on a stack that is production-grade only by accident of how the Clinic was first deployed.

Options:

| Option | Meaning | Assessment |
|---|---|---|
| **A (recommended)** | Redefine the rule by **plane**: real patient data may live only on the *production plane*, which has two hostname sets, `pilot` and `prod`. Pilot is production, with a cohort gate. kx-test keeps one declared, minimal exception (the existing Clinic organisation) until that organisation moves to pilot | Consistent with the brief's goal of no migration; one set of controls to build and audit; makes the existing reality explicit |
| B | Pilot as a separate stack with its own database, real people, then migrate to prod | Violates "no data migration, no account re-creation"; two production-grade stacks cost about double; real data in a second place doubles the audit surface |
| C | Pilot with synthetic data only until GA | Safe, but then it is not a pilot of real customers; contradicts the brief |

**Recommendation: A, with these conditions (all must be true before the first real pilot customer, and they are the same gates as for production):**
1. The production plane exists: separate AWS account (HB05), Multi-AZ database with backups and a tested restore, KMS keys, WAF, alarms, budgets (KX-21 HB01 to HB09), least-privilege deploy roles (not the AdministratorAccess role used for kx-test).
2. Counsel confirms the legal basis, consent texts and data-residency position per market; this standard writes no legal wording. The counsel gate for real-money modes stays NOT_REVIEWED until counsel signs.
3. External penetration test and the open pentest findings closed (handoff section 7, NH017); production IdP chosen (gap G-IDP).
4. Pilot tenants are invited, flagged and listed; patient-facing consent and a documented incident process exist (PDPC breach runbook already in the Clinic repo).
5. The founder records the rule change in the decision log (an amendment to this ADR); until signed, the rule "no real patient data outside production" is read literally and the pilot start is blocked.
6. Honest note about kx-test: the existing real organisation is a declared exception, not a precedent. Do not add further real clinics or patients to kx-test; they go to pilot. If counsel says the exception is not acceptable, the fallback is to freeze that clinic's real usage until pilot exists (a business decision for the founder, not for this document).

### 4. Gaps specific to pilot

| Id | Gap | Needed |
|---|---|---|
| G-IDP | The IdP running today is the hardened dev IdP, which refuses `NODE_ENV=production`; production IdP choice (Cognito default) is open. Accounts created in kx-test on the dev IdP would not become pilot accounts if the product changes | Decide the production IdP before pilot; plan an import of the few kx-test identities (a one-off, for the designated organisation only) |
| G-COHORT | A tenant `cohort` attribute (pilot, ga) is not a documented field today; flags exist per scope and per tenant (ADR-023, ADR-047) | Confirm an existing tenant flag can carry the cohort, otherwise add a configuration kind through maker-checker |
| G-HOST | Whether signed partner requests bind the Host header | Verify in `kiorex-contracts` and the three provider clients |
| G-SHARED-CERT | CloudFront alternate domain names require the certificate in the same account as the distribution | Pilot and prod distributions in one account; DNS in Route 53 of that account |
| G-ANALYTICS | `cohort` tag on growth and operational events and a pilot dashboard | Add to the event envelope as additive field (contracts minor version) |
| G-RETENTION | Pilot data is production data: retention, deletion and export rules apply from day one | Use the existing retention volumes (KX-25) |

---

## Environment configuration standard

_Former file: `_docs/environments/ENVIRONMENT_CONFIGURATION_STANDARD.md`_

ADR-059 (Proposed). Every application resolves its URLs and integration endpoints through environment configuration; the values for a deployed environment are **generated from the registry** (`../registry/service-url-registry.yaml`, tool `validate-registry.mjs --emit`). Provider-agnostic: nothing below assumes AWS except where a section says so. Existing variable names are kept (no rename); this standard adds a handful of identity variables and a generation and validation discipline. Names were collected from the code on 27 Nov 2026 and the repositories remain the authority for exact semantics.

### 1. Rules

1. **No domain in application code.** Not as a default, not in a comment-adjacent constant, not in a test fixture that runs in production. `validate-registry.mjs --scan` reports violations; `--strict` is the CI gate once the repositories are clean (counts in `ENVIRONMENTS.md` section 9). Local development uses `http://localhost:<port>` from `.env` files only (`INTEGRATION.md` ports).
2. **Fail closed in deployed environments.** When `KX_ENV` is not `local`, an app refuses to start if a required URL is missing, is not `https`, points at `localhost` or an IP, or (for web origins and issuers) is not in the generated allow-list. The existing Passport public-mode guard (`apps/dev-idp/src/public-mode.ts`) and the production CORS test in the Clinic are the model.
3. **The registry generates; humans do not type hosts.** A generated file is never edited by hand; a change goes through the registry pull request.
4. **No secret in the registry, in generated config files or in the repository.** Secrets are references (names), resolved at runtime from the cloud secret store.
5. **Build-time values (`VITE_*`, `EXPO_PUBLIC_*`) are baked per environment** from the same commit; the build records the registry hash so a bundle can be matched to a registry version. Everything else is run-time environment.
6. **Pilot uses the production issuer** (the registry emits it); apps never derive the issuer from their own host.

### 2. Configuration categories

| Category | Held in | Examples |
|---|---|---|
| Environment identity | env vars (new) | `KX_ENV` (`dev|test|staging|pilot|prod`), `KX_ENV_TAG` (`kx-test`...), `KX_PLANE`, `KX_REGISTRY_HASH` |
| App base URLs, API endpoints, CDN URL | env vars from registry | see table below |
| Passport endpoints, OAuth client ids, redirect and post-logout URIs | issuer URL in env; clients and URIs in Passport config generated from the registry | `OIDC_ISSUER`, `VITE_OIDC_AUTHORITY`, `EXPO_PUBLIC_OIDC_ISSUER`, client ids per `idp.json` |
| Webhook endpoints | env vars from registry | `KIOREX_OUTBOX_WEBHOOK_URL`, `KIOREX_WEBHOOK_URL` |
| Allowed origins | env var from registry | `CORS_ORIGINS`, `KIORLY_HOME_ORIGINS` |
| Feature flags | not environment configuration: the platform flag service (maker-checker), pushed to products (`KIOREX_FLAGS_URL`) | `clinic.provider_credit_v2`, ... |
| Country and regional configuration | `MARKET_PROFILE` versioned configuration (ADR-055), per tenant | never an env var per country |
| Provider modes | `<KIND>_MODE` and `INTEGRATION_MODES` approval | mock by default |
| Environment-specific infrastructure references | IaC outputs, secret names | database secret ARN by name, bucket names |

### 3. Logical key to existing variable (as found 27 Nov 2026)

| Logical key | Clinic | Platform API | Passport | Pharmacy | Lab | Staff app | Web builds |
|---|---|---|---|---|---|---|---|
| Public web base URL | `APP_WEB_URL`, `WEB_PUBLIC_ORIGIN` | `WEB_BASE_URL`, `PUBLIC_BASE_URL`, `PUBLIC_APP_URL` | (issuer) | `WEB_APP_URL` | `PUBLIC_BASE_URL` | `EXPO_PUBLIC_WEB_URL_*` | |
| API origin (cross-origin callers) | `KIOREX_API_BASE_URL` (towards platform) | `PUBLIC_BASE_URL` | | `PHARMACY_API_ORIGIN` | `LAB_API_ORIGIN` | `EXPO_PUBLIC_CLINIC_API`, `_PHARMACY_API`, `_LAB_API` | `VITE_API_URL` |
| OIDC issuer | `KIOREX_OIDC_ISSUER` | `OIDC_ISSUER` | `ISSUER` | `OIDC_ISSUER` | `OIDC_ISSUER`, `KIOREX_OIDC_ISSUER` | `EXPO_PUBLIC_PASSPORT_ISSUER` | `VITE_OIDC_AUTHORITY`, `VITE_PASSPORT_ISSUER`, `EXPO_PUBLIC_OIDC_ISSUER` |
| Kiorly Home origin | `KIORLY_HOME_ORIGINS` | | `KX_HOME_ORIGIN` | `KIORLY_HOME_ORIGINS` | `KIORLY_HOME_ORIGINS` | | `VITE_KIORLY_HOME_URL` |
| CORS allow-list | (reflects Origin today: gap) | `CORS_ORIGINS` | per-client redirect lists | `CORS_ORIGINS` | `CORS_ORIGINS` | | |
| Webhook to platform | `KIOREX_OUTBOX_WEBHOOK_URL` | | | `KIOREX_WEBHOOK_URL` | `KIOREX_WEBHOOK_URL` | | |
| Flags | `KIOREX_FLAGS_URL` | (owner) | | `KIOREX_FLAGS_URL` | `KIOREX_FLAGS_URL` | | |
| Platform to partner base URLs | | `KIORLY_BASE_URL`, `LAB_BASE_URL`, partner rows | | | | | |
| Widget host, canonical site host | `KIOREX_WIDGET_BASE_URL` | `WIDGET_HOST`, `SITE_CANONICAL_HOST`, `PROVIDER_LINK_BASE_URL` | | | | | |
| App-link hosts | | `EXPO_PUBLIC_LINK_HOSTS` | | | | `EXPO_PUBLIC_LINK_HOSTS` | |

The registry `env:` blocks already generate the subset needed for the first stand-up (`--emit env`). Adding a row to the registry is the only way to add a new generated variable.

### 4. Generation and delivery

```mermaid
flowchart LR
  REG["service-url-registry.yaml<br/>(workspace repo, reviewed)"] --> GEN["validate-registry.mjs --emit"]
  GEN --> CI["GitHub Actions job per repo<br/>(GitHub Environment: test / pilot / prod)"]
  CI --> IAC["IaC (OpenTofu / CDK): task and service env, certificates, DNS"]
  CI --> BUILD["Web and mobile builds (VITE_*, EXPO_PUBLIC_*)"]
  IAC --> RUN["Containers: values injected as environment; secrets by reference"]
  SECRETS["Cloud secret store<br/>/{product}/{env}/{purpose}"] --> RUN
```

- **GitHub Actions:** a reusable step `registry-env` runs the validator, then `--emit env --env $KX_ENV --service <id>` and exports the lines as job env and as IaC variables. GitHub Environments `test`, `pilot`, `prod` hold the AWS role ARN and approval rules (`pilot` and `prod` require reviewers). The existing OIDC trust (`repo:mshall/*`) works for all repositories; scope roles per environment before pilot.
- **IaC (OpenTofu, ADR-028; CDK for the live Clinic until migrated):** hostnames, alternate domain names, certificate names and DNS records are inputs derived from the registry (the existing modules already take `domain`, `zone_name`, `nurse_domain`, `env_vars`). Terraform reads the registry JSON via `--emit`, not by re-typing hosts.
- **Containers:** one image per commit; environment variables are injected by the platform (App Runner `runtimeEnvironmentVariables` and `runtimeEnvironmentSecrets`; any other container host works the same way). No image contains a host. Kubernetes is not used; the same `--emit env` output would feed a ConfigMap if it ever is.
- **Cloud secret management:** Secrets Manager (AWS) with the path convention `/{product}/{env}/{purpose}`; pilot reads the `prod` paths. Cross-product shared secrets (HMAC client secrets, webhook secrets, flags secrets) are generated once per plane and referenced by both sides. The AWS DEV plan's `kxdev/<product>` secrets rename to `/{product}/test/...`.
- **Approvals, promotion and rollback:** `ENVIRONMENTS.md` section 7 (same digest promoted test, pilot, prod; reviewers on pilot and prod; rollback by revision plus registry revert).
- **Environment-specific integration testing:** the post-deploy smoke job resolves every URL from the registry, checks `/health/ready`, `/.well-known/openid-configuration` (`issuer` equals the registry issuer) and a signed partner call per product pair; cross-product e2e (`e2e/`) gets its base URLs from `--emit env` instead of ports when pointed at a deployed environment.

### 5. Boot-time checks every service performs (fail closed outside `local`)

1. `KX_ENV` and `KX_ENV_TAG` agree with the registry mapping.
2. Every URL variable is `https`, has no path surprises, is not loopback or an IP.
3. `OIDC_ISSUER` equals the registry issuer for the plane; discovery document answers.
4. `CORS_ORIGINS`, redirect URIs and Home origins contain no `http:`, no wildcard and no origin of another plane (production lists contain pilot origins, never `test` ones).
5. Non-production environments emit `X-Robots-Tag: noindex` and refuse real-mode provider flags unless `INTEGRATION_MODES` approval exists.
6. A cookie writer rejects a `Domain` attribute.

### 6. Provider-agnostic note

The registry has no AWS concept except `aws_account` and `region` in `environments[]`, which an alternative cloud replaces with its own account keys. DNS and certificates are described by `--emit dns` and `--emit certs`, which any DNS provider or ACME client can consume. The pattern, the pilot-on-production-plane rule and the issuer rule do not depend on Route 53 or CloudFront.

### 7. Sample

`../registry/samples/config.sample.ts` shows an app loading its configuration with no domain literal; `../registry/samples/env.sample` shows the generated file shape. The validator scans these two files strictly.

---

## DNS and domain architecture

_Former file: `_docs/environments/DNS_AND_DOMAIN_ARCHITECTURE.md`_

ADR-059 (Proposed). Hostnames come from `../registry/service-url-registry.yaml`; this document explains how they are served, secured and operated. Costs are estimates at public list prices as understood on 27 Nov 2026: verify before committing. Nothing here was applied.

### 1. Scope

Two registrable domains: `kiorex.com` (patients, identity, platform) and `kiorly.com` (providers, plus the marketing site on the apex). Both bought at registrars the founder controls (domain.com and namecheap.com; the brief does not say which domain sits where, so the founder confirms per domain). `kiorly.link` is referenced in code (short links) and ADR-040 but is not in the brief. Agents never edit registrar records; every record change below is a founder action.

### 2. Naming rules (enforced by the validator)

- Pattern `<service>.<environment>.<domain>`; production has no environment label; an empty service label is the environment apex.
- At most two labels below the registrable domain, so one wildcard level per environment covers every host.
- A service label may not equal an environment label (`test`, `pilot`, `dev`, `staging`) and must be a single DNS label.
- Public names only; no host with `localhost`, an IP address, a port or a path.
- `ai` and any other internal service has `dns: none` (no public record). It is reachable only through the authenticated API gateway or private service discovery.
- Environment apex hosts: `test.kiorex.com` (marketplace test), `kiorex.com` (marketplace prod), `test.kiorly.com` and `kiorly.com` (marketing). `www` redirects to the apex in production and is not a registry service.

### 3. DNS hosting: Route 53 or not

| Option | Cost | Strengths | Weaknesses |
|---|---|---|---|
| A. Registrar DNS only (domain.com, Namecheap) | free | no new moving parts; fine for a handful of test records | manual edits for every host and every ACM validation CNAME (about 40 records for test alone, more at pilot); no IaC; apex alias to CloudFront needs ALIAS or ANAME support that must be verified at each registrar; two vendors with two UIs; the founder is the bottleneck for every change |
| B. Cloudflare free plan as DNS only (grey cloud) | free | API, CNAME flattening at the apex, solid free DNSSEC | a third vendor; proxying (orange cloud) in front of CloudFront would double-CDN and is not recommended; not part of existing IaC |
| C. **Route 53 hosted zones, delegated from the registrars** | about USD 0.50 per hosted zone per month plus about USD 0.40 per million standard queries; alias records to CloudFront are free of query charge | already the project standard (ADR-028, KX-21 `dns_certs` module, HB08, `infra/tofu/live/prod/global/dns` with CAA and DNSSEC); ACM validation records and all host records generated from the registry; apex alias; the founder edits only NS records | about USD 1 to 2 per month; zones live in an AWS account that must be trusted with the domain |

**Recommendation: C, introduced in two steps, because it removes the founder as the per-record bottleneck for a small cost.**
1. **Now (kx-test):** create two hosted zones for the *child* names `test.kiorex.com` and `test.kiorly.com` in the kx-test AWS account. The founder adds one NS record set named `test` at each registrar pointing to the four Route 53 name servers. Everything else at the registrars (website, mail, MX, SPF, verification records) is untouched. Blast radius: only names under `test.` can change. Estimated additional cost about USD 1 per month.
2. **Before pilot:** delegate the full apex zones `kiorex.com`, `kiorly.com` (and `kiorly.link` if kept) in the production account, with CAA and DNSSEC as already designed in `infra/tofu/live/prod/global/dns`. Then the parent zone holds an NS record for `test` pointing at the child zones (managed from the registry), so step 1 keeps working. Mail records must be copied into the new zone before the registrar NS switch, otherwise email stops. Request registrar lock and DNSSEC DS at the same time.

When the answer would be A instead: if the founder wants zero AWS dependency for DNS or does not want to give AWS control of the domain, option A works for kx-test at USD 0 with manual records. The standard stays valid because the registry can emit a record list (`--emit dns --env test`) to paste.

Verify before approval: that each registrar allows NS records on a subdomain (`test`) and lists the ALIAS capability at the apex, and whether the domains have DNSSEC enabled today (enabling DNSSEC on a delegated child requires the DS record in the parent).

### 4. Record policy

| Topic | Policy |
|---|---|
| Records for CloudFront hosts | Route 53 alias A and AAAA to the distribution; CNAME at registrar DNS in option A |
| Records for App Runner custom domains | CNAME to the service domain plus the validation CNAMEs App Runner prints (used only where a service is not behind CloudFront) |
| Wildcard DNS records (`*.test.kiorex.com`) | **Not used.** A wildcard record makes every typo resolve and widens subdomain-takeover exposure. Only explicit records generated from the registry. Wildcards are for certificates only |
| TTL | 300 seconds for non-production and for first 30 days of any new host; 3600 once stable; apex and NS 86400 |
| Dangling records | The pipeline deletes a record when its registry entry is removed; a quarterly check compares the zone to `--emit dns` |
| Mail | Existing SES identity `mail.kiorly.com` (`email_domain` in tofu) stays in the `kiorly.com` zone; never delegate a child zone that contains mail records |
| CAA | `0 issue "amazon.com"` on apex zones (already in the tofu dns module) |
| Environment records | One record set per environment and domain, in that environment's zone: a mistaken change to `test` cannot touch `kiorex.com` |

### 5. TLS certificates

- **One ACM certificate per environment and domain**, never one shared wildcard: `*.kiorex.com` does not cover `api.test.kiorex.com` and, worse, a production wildcard must not be deployable on a test host. Names per certificate: `<env>.<domain>` and `*.<env>.<domain>` (production: `<domain>` and `*.<domain>`). Generated: `node _docs/registry/validate-registry.mjs --emit certs`. The validator fails if a host is not covered by its own environment's certificate, or if the production certificate would also cover a non-production service host.
- Request in **us-east-1** for CloudFront; in eu-central-1 for any regional endpoint (ALB, API Gateway). App Runner custom domains manage their own certificate.
- DNS validation CNAMEs sit in the environment's own zone, so they renew automatically (ACM renews about 60 days before expiry as long as the CNAME exists and the certificate is in use). ACM public certificates are free; **cost USD 0**.
- Wildcard limitation, stated plainly: one label only (`*.test.kiorly.com` covers `clinics.test.kiorly.com`, not `x.clinics.test.kiorly.com`), and the wildcard covers a name before a service exists, so every certificate use must be reviewed. Private keys of ACM certificates are not exportable; do not plan on mounting them in containers.
- The pilot environment needs its own certificate (`pilot.<domain>` + `*.pilot.<domain>`) even though it runs on the production plane, so the pilot names can be retired without touching the production certificate.
- Pin nothing: no HPKP, and no hostname pinning in the mobile apps beyond the system trust store.

### 6. Edge, CDN, WAF, gateway, rate limiting, DDoS

```mermaid
flowchart LR
  U["Browser / app"] --> DNS["Route 53 alias"]
  DNS --> CF["CloudFront (per host)<br/>TLS, HSTS, security headers,<br/>noindex header in non-prod"]
  CF -->|"/ (static)"| S3["S3 (OAC)"]
  CF -->|"/api/*"| AR["App Runner API"]
  CF -.->|"api.* gateway: /clinics /pharmacies /labs<br/>prefix stripped by CloudFront Function"| AR
  AR --> RDS[("RDS PostgreSQL (private)")]
```

- **CDN:** CloudFront price class 100, as today (the existing Clinic distribution). Egypt latency to a European edge is acceptable for a first launch; verify with a measurement from Cairo before pilot and move to price class 200 only if the measurement justifies the cost.
- **WAF:** AWS WAF web ACL in front of public production hosts (HB01), about USD 5 per ACL per month plus USD 1 per rule plus per-request charges (estimate). Not used in kx-test; the edge gate below is the cheaper control there. One ACL per public CloudFront distribution is the cost driver: group hosts by distribution to keep it small.
- **API gateway:** `api.<env>.kiorex.com` and `api.<env>.kiorly.com` are single hosts. For Kiorly the first path segment selects the product (`/clinics`, `/pharmacies`, `/labs`) and is stripped by a CloudFront Function before the origin, so each product keeps its existing `/api/v1` prefix. This replaces ADR-038's `api.clinic|pharmacy|lab.*` (too deep for one wildcard). It needs a per-product check (back-channel logout paths and `Set-Cookie` free responses) and is marked `planned`; until then each web serves same-origin `/api/*`, which is today's Clinic design and needs no CORS.
- **Rate limiting:** application limiters exist and share state through Postgres; add a WAF rate rule per host class (sign-in, handoff, intake) at pilot (launch guide 1.6). Non-production: application limiters only.
- **DDoS:** AWS Shield Standard is automatic on CloudFront and Route 53 at no cost. Shield Advanced (about USD 3,000 per month) is not justified for an Egypt-first launch.
- **Mutual TLS:** only for a partner who asks (founder decision D in the handoff); today partner calls are HMAC-signed.

### 7. Private DNS and service discovery

Databases, brokers, caches, observability, secrets and internal comms stay private (no public records, no public listeners). On AWS: RDS in private subnets, Secrets Manager and KMS via VPC endpoints or in-VPC access, and App Runner VPC connector for private databases (the live Clinic does this). Internal service names, if ever needed, use a private Route 53 hosted zone with a non-public suffix (for example `kx.internal`) that is never resolvable from the internet; none exists today and none is needed until services call each other privately. `ai.<env>.kiorex.com` is reserved and has no record.

### 8. Security

#### 8.1 Cookies and sibling subdomains
- Rule (already ADR-038, kept): session cookies are host-only. Passport cookies are set on `passport.<env>.kiorex.com` only; **never `Domain=.kiorex.com` or `.kiorly.com` in any environment**, and never a cookie shared between `test` and `prod` hosts.
- Add the `__Host-` prefix to session and CSRF cookie names (requires `Secure`, `Path=/`, no `Domain`). A `__Host-` cookie cannot be overwritten by a `Domain=.kiorex.com` cookie planted by a sibling subdomain ("cookie tossing"), which is the realistic attack from a compromised or abandoned `test.*` host against `passport.kiorex.com`.
- `SameSite=Lax` for the SSO redirect flow, `HttpOnly`, `Secure`. Tokens go in `Authorization` headers for APIs (bearer-only, as the Clinic API already is).
- Residual risk the brief asks about: because `test.kiorex.com` and `passport.kiorex.com` share a registrable domain, a compromised non-production app could still set a *non-prefixed* cookie for the whole domain, read nothing, but cause confusion for apps that do not use `__Host-`. Mitigations: `__Host-` everywhere, no application reads an unprefixed cookie, HSTS with `includeSubDomains` only once every subdomain is HTTPS, and a CI test that fails if any `Set-Cookie` contains `Domain=`. If an audit still rejects the shared domain, move non-production to a separate registrable domain (about USD 10 to 15 per year); the registry already derives names from `domains`, so the change is one edit.
- Non-production and production never share secrets, OIDC clients, JWT keys, KMS keys, databases or buckets. `kx-test` clients have `kx-test`-only redirect URIs; the production issuer never lists a `test` redirect URI. The one deliberate overlap is pilot, which uses the production issuer on purpose and lists pilot redirect URIs (generated, see `ENVIRONMENTS.md`).

#### 8.2 Non-production access control and indexing
`robots.txt` and `noindex` are advisory. Real controls, cheapest first:
1. **Invitation-only accounts:** no public sign-up in `test`, `dev`, `staging`; Passport accounts created by an admin or invitation.
2. **CloudFront Function edge gate** (free tier) for non-allow-listed visitors: require a shared header or cookie token on every non-production host except health checks and the OIDC discovery and JWKS endpoints that other products must reach; otherwise answer 403. Not used on pilot or production.
3. **`X-Robots-Tag: noindex, nofollow, noarchive`** on every non-production response plus `Disallow: /` in `robots.txt`, set at the CDN from `KX_ENV`; the marketing and marketplace sitemaps are not served outside production. Pilot stays `noindex` until general availability.
4. **WAF IP allow-list or Passport-gated pages** only where a host must be public but private to a team; WAF is not bought for kx-test.
The edge gate is NOT applied to `clinics.test.kiorly.com` (and the legacy `cloudfront.net` host) while it carries the real organisation: that host stays protected by the Clinic login alone, exactly as today, so the clinic's day-to-day use cannot be broken by a gate.

#### 8.3 CORS, redirect URIs, back-channel logout
Generated, never hand-typed: `node _docs/registry/validate-registry.mjs --emit cors --env test` and `--emit redirects --env test` (the second prints, for the issuer environment, every OIDC client's redirect URIs, post-logout URIs and back-channel URI). In production the list is the union of prod and pilot (same plane). `cloudfront.net` legacy hosts appear only in the environment they belong to. Exact-match comparisons only, no wildcard origins, no reflected `Origin` (Clinic `origin: true` is the one exception and is a gap, section 9 of the strategy doc). Apps keep rejecting a redirect URI not in their list.

#### 8.4 Cross-domain authentication
Passport is the single IdP per plane: `kiorly.app` (Kiorly Home) and all products on `kiorly.com` sign in at `passport.<issuer env>.kiorex.com` through standard authorization code with PKCE. Cross-domain SSO works through the Passport session cookie on the Passport host only; products never share a cookie. Back-channel logout URIs are generated per client. Third-party sign-in (Apple, Google) stays behind Passport.

#### 8.5 Secrets and configuration
Secrets by reference only, `/{product}/{env}/{purpose}` in Secrets Manager; the registry holds no secret and no credential. CI role per environment; kx-test may use the existing admin OIDC role, pilot and prod may not.

### 9. Hardcoded hosts found in application code (scan of 27 Nov 2026, informational)

`node _docs/registry/validate-registry.mjs --scan` lists them (runtime code only; tests, docs, infra, generated and seed files are skipped; event identifiers `https://schemas.kiorex.com/...` are skipped because they are frozen identifiers). Count: **kiorex-platform 23, clinics-management 10, kiorex-account 2, kiorly 2; kiorly-pharmacy, kiorly-lab, kiorex-contracts and kiorex-pay-contract 0.** Most are production defaults that an environment variable already overrides; they are gaps against "domains configurable, never hardcoded", not live defects. `--strict` turns them into failures once fixed.

| Repo | Where | Note |
|---|---|---|
| kiorex-platform | `common/config.ts`, `public-site/site.config.ts`, `growth/config/growth-defaults.ts` (`kiorex.com`, `book.kiorex.com`, `cdn.kiorex.com`, `kiorly.link`), `referral-code.ts`, `campaign.service.ts`, `campaigns-public.controller.ts`, `lifecycle-admin.controller.ts`, `link-landing.controller.ts`, `widget.config.ts`, `widget-policy.service.ts`, `wa-templates.ts`, `mobile/app.config.ts`, `mobile/src/lib/deepLink.ts`, `ops/.../UtmBuilder.tsx`, `web/.../LandingPage.tsx`, `apps/api/.env.example:65` | Defaults and examples; the growth defaults are versioned configuration and need a registry-driven bootstrap |
| clinics-management | `nurse/nurse-edition.ts`, `web/src/lib/edition.ts`, `auth/kiorex-oidc.port.ts:55` (`nurse.kiorly.com`), `billing/pay/pay-collections.service.ts`, `growth/growth-referral.service.ts` (`app.kiorly.com`), `provider-links/widget-settings.ts` (`book.kiorex.com`), `messaging/email-domain-auth.ts` (`mail.kiorly.com`) | `nurse.kiorly.com` matters: Nurse is detected by host |
| kiorex-account | `dev-idp/src/scim.ts:149` (`account.kiorex.com` documentation URI), `kiorly-home/src/App.tsx:15` (`www.kiorex.com` fallback) | change with ADR-059 |
| kiorly (staff app) | `app.config.ts:24`, `src/lib/deepLink.ts:26` (`www.kiorly.com`) | universal-link host, see 11 |
| Not hosts | `@kiorex.com` / `@kiorly.com` e-mail addresses in demo seeds and UIDs; `schemas.kiorex.com` | ignore |

### 10. Failover and disaster recovery

- Route 53 health checks plus failover records only for production, only where a second origin exists. Today every product has one region (Frankfurt) and a Multi-AZ database; DNS failover to another region is not designed and not needed for a first launch (ADR-015: Egypt tenants in the Frankfurt cell).
- DR for DNS itself: zones are generated from the registry, so a lost zone is recreated with `tofu apply` and the registrar NS records re-pointed (founder action, hence TTL 86400 on NS only). Keep an offline export of each zone (`aws route53 list-resource-record-sets`) in the audit bucket.
- The status page (`status.kiorex.com`) must be hosted outside our own AWS account and DNS provider path (third-party status service on a CNAME) so it works during our outage.
- The public domain name is independent of the physical hosting region: moving a market's data to another cell changes origins, not hostnames (`ENVIRONMENTS.md`).

### 11. Mobile universal links and deep links

- **Kiorly staff app** (`com.kiorly.app`, scheme `kiorly://auth/callback`): association host today `www.kiorly.com`, path `/open/*`. Standard: `app.<env>.kiorly.com` (Kiorly Home). Associated domains are compile-time, so the host must be fixed before the first store build; `www.kiorly.com/signin` 301-redirects to `app.kiorly.com/signin` during the transition. Staff app association files: `config/app-links/apple-app-site-association.json` and `assetlinks`; Apple Team ID and Android SHA-256 stay NEEDS_HUMAN.
- **Kiorex patient app** (`com.kiorex.app`, scheme `kiorex://`): host is the marketplace host of the environment (`kiorex.com` in production), with `/{locale}/{cc}/doctor/*` and the other documented paths.
- **Non-production builds:** separate bundle ids (`.test`) and schemes (`kiorly-test`, `kiorex-test`) so builds install side by side and a test build can never claim the production association. Custom schemes are not unique and can be claimed by any app; Passport relies on PKCE, and universal or app links are preferred in production.
- AASA and `assetlinks.json` are served from the host of each environment with `Content-Type: application/json`, no redirect, and cached short during rollout.

---

## International domain routing

_Former file: `_docs/environments/INTERNATIONAL_DOMAIN_ROUTING.md`_

ADR-059 (Proposed). A new country is launched by configuration, not by a new codebase, host or deployment. Market configuration itself is ADR-055 (`MARKET_PROFILE`, Proposed) and the per-market packs of ADR-014. This document only fixes how countries appear in URLs. Hostnames: `../registry/service-url-registry.yaml` (no country-specific host exists or is needed).

### 1. Kiorex (patients): country in the path of the marketplace host

| Item | Rule |
|---|---|
| Host | the marketplace host of the environment (`kiorex.com` in production, `test.kiorex.com` in kx-test); one host for every country |
| Canonical URL (existing, as built) | `/{locale}/{cc}/...` for example `/ar/eg/doctor/<slug>`, locale `ar` or `en`, country code lowercase ISO 3166-1 alpha-2 (`kiorex-account/config/domains.json` `appLinks.patient` paths; patient app link patterns; SEO canonical host) |
| Short entry routes (founder brief) | `/eg`, `/sa`, `/ae`, `/kw`, `/qa`, `/bh`, `/om`, `/gb` |
| Entry route behaviour | `GET /{cc}` answers **302** to `/{locale}/{cc}/` where locale comes from the saved preference, then `Accept-Language`, then the market's default language. It is a convenience and marketing URL, never the canonical SEO URL, so there is no duplicate content. The bare apex `/` shows a country chooser or redirects by saved choice, never by IP alone |
| Unknown or disabled country | 404 with a country chooser; a country becomes routable only when its market configuration is published and its launch gate recorded |
| SEO | `hreflang` alternates for every enabled `{locale}/{cc}` combination plus `x-default`; sitemap per country; canonical always the long form (ADR-055 stores the "canonical URL segment" per market); non-production serves no sitemap |
| Deep links | patient app association paths cover `/{locale}/{cc}/doctor/*`, `/clinic/*`, `/invite/*` and the existing short paths; the entry routes `/{cc}` are not claimed by the app |

Why not country subdomains (`eg.kiorex.com`) or country domains: one certificate wildcard level, one SEO domain authority, no per-country DNS and certificates, and consistent with the existing as-built URLs. Country domains (`kiorex.com.eg`) are a later, optional marketing decision; they would be additional entries in the registry that 301 to the path form.

Initial set: only Egypt is live. SA and AE exist in code defaults; KW, QA, BH, OM and GB are listed by the founder as targets and do not exist in configuration yet (ADR-055 lists EG, SA, AE and the synthetic ZY). Adding a country is a configuration publication, not a release.

### 2. Kiorly (providers): country comes from the tenant, not the host

Kiorly hosts (`app`, `clinics`, `pharmacies`, `labs`, `api`) are the same for every country. The country of a session is resolved from the **organisation and tenant configuration** (market pack and `MARKET_PROFILE` bound to the organisation), never from the subdomain. Reasons: a clinic group may span countries, hosts stay bookmarkable when a clinic moves country, and no per-country certificates or deployments are needed.

### 3. What is country-specific (all configuration)

Language and direction; currency and tax lines (never tax-authority integration, rule 1); payment providers and settlement rails (for example CBE bank-only payout in Egypt); communication providers (WhatsApp, SMS aggregator, e-mail, push); healthcare regulation, licensing and professional verification; data residency and regional infrastructure; subscription pricing; marketplace commission models (rate policy is per organisation type and per market, maker-checker, counsel gate per market); feature availability (flags with country scope); working days and time zones; legal agreements and consent text per market (AR/EN versioned, no wording shipped).

### 4. Public domain names versus hosting region

The URL says nothing about where data lives. A market's `data cell` (ADR-055, ADR-015) decides the origin region: today every market maps to the Frankfurt cell, and there is one cell. When a market needs residency in another region, the cell is added behind the same hostname:
- CloudFront origin selection by cell attribute (path or a lookup at the API), or
- a second regional API origin chosen by the tenant's cell, with Route 53 latency or geolocation records **only if** the founder and counsel approve (a decision still open, ADR-055 "Open").
No hostname changes for end users in either case. Until a second cell exists, do not build cell routing (cost and complexity).

### 5. Currency, locale and time zone are not derived from the host

They come from the market configuration and the user's explicit settings. The host and the path are routing hints only.

### 6. Launching a country (checklist, no code release)

1. Counsel work for the market (licence, consent regime, health-advertising rules, data residency): ADR-055 and KX-15; nothing is invented here.
2. Market profile drafted in the wizard, approved by a second super admin (maker-checker).
3. Languages, currency, tax lines, providers (mock first), time zone and working week set.
4. Launch gate recorded by a person; flags with the country scope enabled for a cohort.
5. The `/{cc}` entry route and the `{locale}/{cc}` pages become routable; sitemap and `hreflang` publish; registry unchanged.
