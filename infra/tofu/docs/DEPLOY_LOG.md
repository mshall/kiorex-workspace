# kx-test deploy log

Chronological record of the kx-test deployment, hardening, MFA, sweep, closing and clinic-access releases. Nothing here is a production deployment.

> Consolidated 1 Dec 2026 from 6 documents (see `_docs/DOC_MAP.md`). Status labels in each part are unchanged; the earlier files stay in git history.





## kx-test release: Kiorly Home sign-in UX redesign (6 Dec 2026)

| Field | Value |
|---|---|
| Scope | Static Home only (no tofu, no API, no seed, no Dr Ahmed Shall impact) |
| Cause | Product chooser on `app.test.kiorly.com/signin` was a cramped wrap; redesigned to workplace rows/grid with blurbs, accent rings, 2D keyboard nav, AA dark contrast |
| Home | `kiorex-account` `a590623` (chooser redesign + brand-pane strip); `build-for-env.sh test`; synced `kx-test-site-kiorly-app-990597228737`; CloudFront `E1OVD4ZLIWAK4P` invalidations `I93OASMH2J1AA9IB0LKRIOMIBK`, `I667OMW80FGR0QGTAFWJEWIX5K` |
| Proof | Live HTML references `index-BvL-alSY.js` / `index-ohPcVBrl.css`; Home e2e focused 15/15 + prior 64/64 LOCAL_E2E_TESTED |

## kx-test release: CDO UI/UX specialty chips + icons (6 Dec 2026)

| What | Artefact |
|---|---|
| Scope | Patient web only (no tofu, no API image, no seed, no Dr Ahmed Shall impact) |
| Platform | PR https://github.com/mshall/kiorex-platform/pull/5 tip `a4892277` (web CI green; full suite awaiting api integration) |
| Build | `scripts/build-frontends.sh web` with registry `web.build.env`, `VITE_BUILD_ID=a4892277`, `build-id.json` emitted |
| Sync | `scripts/sync-static-site.sh` → `kx-test-site-kiorex-marketplace-990597228737`, CloudFront `E2LL663XIANQEF` invalidation `I8Q3JK0J4A3PVCF22LQR7QLPE0` |
| Fixes | SpecialtyChips flex-nowrap + +N more; SpecialtyIcon catalogue marks; landing not-live badge dedupe; empty-no-market copy; design SSOT grey docs (workspace `00c3563`) |

## kx-test release: platform security + gitleaks baseline (6 Dec 2026)

| Field | Value |
|---|---|
| Release | `20261205T233806Z-ca618d5b` |
| platform | `dfdd09e` (merge of PR #4: sslmode refuse + cross-spawn + gitleaks baseline + CI flake harden + D-2 docs) |
| passport / pharmacy / lab / radiology / dental | unchanged from `20261205T131506Z-8ad8e07d` |
| Smoke | `kxtest-smoke.sh` SMOKE_FAILS=0 |
| Live Clinic | not dispatched |
| Rollback | `deploy.sh test --rollback` |


## kx-test release: pharmacy + lab security tips (5 Dec 2026)

| Field | Value |
|---|---|
| Release | `20261205T131506Z-8ad8e07d` |
| pharmacy-api | `c5af84b` (cross-spawn override + a11y menu focus; CI green) |
| lab-api | `32d680d` (cross-spawn override + a11y menu focus; CI green) |
| radiology/dental | kept `539f143` / `6cc1695` |
| platform / passport | held `ba4cc8b` / `680a2c90` — tip `0ca27311` CI flaky (SEO hash + growth parallel reserve); rerun in progress |
| Static | Pharmacy + Lab webs rebuilt+synced; CF `I2V5V6GWEG90VFVQODVJUN2SJD`, `I3PZOP2SMEIOU1GSVGKMBOL8WB` |
| Smoke | `kxtest-smoke.sh` SMOKE_FAILS=0 |
| Live Clinic | not dispatched |
| Rollback | `deploy.sh test --rollback` |


## kx-test release: radiology GCM + dental csvWriter (5 Dec 2026)

| Field | Value |
|---|---|
| Release | `20261205T125705Z-1701231a` |
| radiology-api/web | `539f143` (AES-GCM authTagLength 16; CI green) |
| dental-api/web | `6cc1695` (R12 csvWriter; CI green) |
| platform / passport / pharmacy / lab | held at live `ba4cc8b` / `680a2c90` / `707d6aa` / `c9bbc85` (platform tip `0ca27311` CI in progress; pharmacy/lab security tips blocked until a11y CI green) |
| Smoke | `kxtest-smoke.sh` SMOKE_FAILS=0; radiology/dental `/readyz` `/app` 200 |
| Live Clinic | not dispatched |
| Rollback | `deploy.sh test --rollback` → previous release |


## 2026-12-05 — Dark theme grey (not navy) across Kiorex & Kiorly (kx-test)

| What | Artefact |
|---|---|
| Brand kit | `_brand` dark surfaces `#111113` / `#18181B` (was navy `#0C0D1F` / `#161835`); workspace `3d57b27` |
| Passport | image `kx-test/passport:680a2c90` (account `680a2c9`), release `20261205T114749Z-ebac4552`; live `/static/brand/tokens.css` has `--kx-bg: #111113` |
| Home | rebuilt + synced `kx-test-site-kiorly-app-…`, CF `E1OVD4ZLIWAK4P` `I1BPJVAHIDLDOXBRFSSPAL0I70` |
| Marketing site | synced `kx-test-site-kiorly-marketing-…`, CF `E15BCBE1TTZP1L` `I9CE8WL2R1DSBOHZY3NSR485LA` |
| Patient web | platform `1ce6184` vite build → marketplace bucket, CF `E2LL663XIANQEF` `I25DMAMOFJQ1RE5ISULAK9BJTJ` |
| Ops (both admins) | synced; CF `E3QZ8P1W9X4CC` `I32PTX5PJBDB19RIZKDN91SG3K`, `EQGFK1VR1MHT5` `I9NX5P3HDRZZVKZHYX922Q7BDJ` |
| Pharmacy / Lab web | `60634d8` / `62ac348` → pharmacies/labs buckets; CF `E3G9V72X5CEJC2` `I3X2Z5HS2K0VNP2QAWT84UZ8SK`, `E2L76Q76R1IOYS` `I4BZKYQZ7PGWQ8R5XEAE49WI1P` |
| Clinic | `main` `ae83985` + `kiorex` `648f3b1` (App Runner deploy from main push); Radiology/Dental already grey via KVF |

No tofu. No secret changes. No data wipe. Dr Ahmed Shall seed path untouched.

## 2026-12-05 — Kiorly Home: Radiology + Dental tiles + Passport redirects (kx-test)

No tofu. No product image rebuild.

| What | Artefact |
|---|---|
| Cause | `build-for-env.sh` / `dev-tier.ts` never passed Radiology/Dental origins, so `AVAILABLE_CARDS` hid those tiles on `app.test.kiorly.com`. Passport `/kx/test/passport` overrides also lacked `kiorly-radiology-web` / `kiorly-dental-web` test redirect URIs (D15 residual). |
| Home | `kiorex-account` tip after this change: rebuilt with `scripts/build-for-env.sh test`, synced to `kx-test-site-kiorly-app-990597228737`, CloudFront `E1OVD4ZLIWAK4P` invalidation `IBGDF1G8HB4C566QZ9DNV60CDA`. Bundle holds `radiology.test.kiorly.com` and `dental.test.kiorly.com`; no localhost. Unit tests 33 pass. |
| Passport | Merged registry-emitted overrides into `/kx/test/passport` `KX_CLIENT_OVERRIDES_JSON` (clinic secret preserved; public rad/dental clients added). Redeployed same Passport tag `f1803e08` so host re-rendered env. Live authorize: rad/dental redirect URIs → 303; foreign URI → 400 `invalid_redirect_uri`. |
| Live UI | `/signin` shows six tiles (Clinic, Nurse, Pharmacy, Lab, Radiology, Dental). Radiology/Dental are Passport-only (by design); selecting Radiology → Passport phone OTP page (`Signing in to Kiorly`). |
| Not done | Full OTP→product shell signed-in proof for a real staff-linked phone (needs a test persona with radiology/dental staff link). Password email/password remains for Clinic (and Pharmacy/Lab when `AUTH_MODE` allows); Radiology/Dental stay Passport-only. |


## 2026-12-05 — Kiorly Home: Radiology + Dental tiles + Passport redirects (kx-test)

No tofu. No product image rebuild.

| What | Artefact |
|---|---|
| Cause | `build-for-env.sh` / `dev-tier.ts` never passed Radiology/Dental origins, so `AVAILABLE_CARDS` hid those tiles on `app.test.kiorly.com`. Passport `/kx/test/passport` overrides also lacked `kiorly-radiology-web` / `kiorly-dental-web` test redirect URIs (D15 residual). |
| Home | `kiorex-account` tip after this change: rebuilt with `scripts/build-for-env.sh test`, synced to `kx-test-site-kiorly-app-990597228737`, CloudFront `E1OVD4ZLIWAK4P` invalidation `IBGDF1G8HB4C566QZ9DNV60CDA`. Bundle holds `radiology.test.kiorly.com` and `dental.test.kiorly.com`; no localhost. Unit tests 33 pass. |
| Passport | Merged registry-emitted overrides into `/kx/test/passport` `KX_CLIENT_OVERRIDES_JSON` (clinic secret preserved; public rad/dental clients added). Redeployed same Passport tag `f1803e08` so host re-rendered env. Live authorize: rad/dental redirect URIs → 303; foreign URI → 400 `invalid_redirect_uri`. |
| Live UI | `/signin` shows six tiles (Clinic, Nurse, Pharmacy, Lab, Radiology, Dental). Radiology/Dental are Passport-only (by design); selecting Radiology → Passport phone OTP page (`Signing in to Kiorly`). |
| Not done | Full OTP→product shell signed-in proof for a real staff-linked phone (needs a test persona with radiology/dental staff link). Password email/password remains for Clinic (and Pharmacy/Lab when `AUTH_MODE` allows); Radiology/Dental stay Passport-only. |

## Contents of this document

1. kx-test deploy log (27 Nov 2026)
2. kx-test hardening release (27 Nov 2026, afternoon)
3. kx-test release: MFA policy and no published demo TOTP secrets (27 Nov 2026, evening)
4. kx-test release: final whole-ecosystem sweep (27 Nov 2026, evening)
5. kx-test release: closing test run (27 Nov 2026, evening)
6. kx-test: live Clinic access hardening, cheaper egress, Lab release, test organisation (27 to 28 Nov 2026)

---

## kx-test deploy log (27 Nov 2026)

_Former file: `infra/tofu/docs/DEPLOY_LOG_kx-test.md`_

No secret values in this file. Host `i-0823d9ef0bcda4a52`, account 990597228737, eu-central-1. The Clinic stack (E1DE0H2K3M17YL, its RDS and App Runner) was not touched.

### What runs
Images (arm64, ECR `kx-test/*`): platform `2958d42c`, passport `1809726c`, pharmacy-api `52967f05`, lab-api `c0ef1c5e`. One container with jobs on (`kx-test-platform-jobs`), Caddy, PostgreSQL 16 (private). Seed images (not part of the release) are in the same repos as tags `seed-<sha>`.
Static: patient web and ops console (platform `2958d42c`), pharmacy web (`52967f05`), lab web (`719af05`), uploaded to the four site buckets, CloudFront invalidated.

| URL | Result |
|---|---|
| https://api.test.kiorex.com/api/v1/health/live, /ready | 200 |
| https://passport.test.kiorex.com/healthz, discovery, /jwks | 200, endpoints on the public https host |
| https://pharmacies.test.kiorly.com/api/v1/health/live, /ready | 200 (database ok) |
| https://labs.test.kiorly.com/api/v1/health/live, /ready | 200 (database ok) |
| https://test.kiorex.com, https://admin.test.kiorex.com, pharmacies, labs (SPA) | 200, no localhost URL (only library constants) |
| https://test.kiorex.com/api/v1/health/live and admin | 200 (same-origin /api now routed) |
| https://webhooks.test.kiorex.com/api/v1/webhooks/* only | other paths 404 by design |

### Steps and fixes
1. Secret bags `/kx/test/{platform,passport,pharmacy,lab}` written with generated values (platform also carries the template literals and the registry-generated host file). Providers stay mock. Pharmacy and Lab run `AUTH_MODE=oidc` (this disables Lab dev sign-in: `POST /auth/dev-login` answers `DEV_AUTH_DISABLED`).
2. Fix: compose set `NODE_ENV=production` for Passport, which the dev IdP refuses by design. Now `development` (public DEV mode).
3. Fix: Caddy multi-value header matcher invalid; now `header_regexp`. Caddy bind-mounts a file from a directory that every deploy replaces, so a changed Caddyfile never reached the running container; `kx-deploy.sh` now force-recreates caddy on each release (also patched on the host copy).
4. Fix (infra, applied with targeted tofu, CloudFront only): the patient web and ops console call `/api/*` on their own host, so `kiorex.marketplace` and `kiorex.admin` now have `with_api = true`; pharmacy and lab also route `/marketplace/*` (signed Kiorex partner API, outside `/api/v1`); new `api_paths` option in the services variable.
5. Fix (infra): CloudFront used the AllViewerExceptHostHeader origin policy, so Passport built its discovery URLs from the EC2 host name. Now AllViewer (public Host reaches the app) plus `X-Forwarded-Proto: https` set by Caddy.
6. Fix (code, kiorly-lab commit 719af05): the Lab web did not type-check (`Input` rejected `ref`); `ComponentProps<"input">`.
7. Seeds (founder said demo data existed; checked: the databases were empty, nothing duplicated): Passport demo seed (46 accounts); Pharmacy base and demo; Lab base and demo; platform BASE seed run with `NODE_ENV=production` (flag registry, commission defaults, no dev product keys, no dev gates).
8. Security clean-up after the seeds: the Pharmacy and Lab seeds register Kiorex clients with the PUBLISHED dev secrets. Those rows were deactivated and replaced by generated clients (`kx_test_pharmacy`, `kl_test_kiorex`); the platform `PartnerRegistration` rows (`pr_pharmacy_test`, `pr_lab_test`) use the public hosts and the same generated secrets (stored encrypted, never printed).
9. Passport clients: `KX_CLIENT_OVERRIDES_JSON` from `client-overrides:emit --env test --with-secrets --backchannel same-origin`. Authorization requests with the registered redirect URIs are accepted for kiorex-web, kiorex-ops, kiorly-home, kiorly-pharmacy-web, kiorly-lab-web; an unregistered URI gets 400.

### Verification
- Platform to Pharmacy (`GET /pharmacies`, `/catalogue`) and platform to Lab (`/tests`) through the public hosts, HMAC signed: 200, 100 catalogue items, 400 lab tests.
- Browser: Pharmacy web to Passport, phone OTP (code read from the Passport container log, mock sender), passkey step skipped, back to the Pharmacy web, `/auth/oidc/exchange` 200. Then `/auth/me` 403 for the seeded owner persona (+201000002007): almost certainly the production rule "privileged roles need MFA"; not confirmed from a log. Use a non-privileged persona or one with TOTP.
- CORS: allowed origins get `access-control-allow-origin` on the platform API (test, admin); `evil.example.com` is refused. Origin bypass (EC2 DNS name direct) times out.

### Not done / blockers
- Platform DEMO seed: it needs demo providers synced from a Kiorly Clinic (`no demo providers: run Kiorly demo seed + provider sync`) and records public dev gate evidence and dev product keys unconditionally. Needs a founder decision (a synced demo Clinic, or a trimmed seed). The platform base seed is in.
- Clinic is not wired to Passport (separate Clinic deploy, outside this task).
- `webhooks`, `book.test.kiorex.com` (widget host) are not separate CDN hosts yet.
- Pharmacy/Lab outbox events to the platform were not driven end to end (clients registered; send an order to test).
- Passport CORS reflects any origin (dev IdP behaviour); the Passport container logs OTP codes (mock mode), so anyone with host access sees codes.
- Committed locally in the workspace repo; nothing pushed.

### Kiorly marketing site and Kiorly admin hosted (27 Nov 2026)
No secret values here. Clinic stack untouched.

**Infra (OpenTofu, `infra/tofu/envs/test`, additive: 21 added, 5 changed in place, 0 destroyed).** `static_site` module extended (not copied): per-service `rewrite = "spa" | "directory"` (directory = the kiorly-site CloudFront Function, loaded from `kiorex-account/apps/kiorly-site/deploy/cloudfront-index-rewrite.js`, plus 403/404 -> `/404.html` with status 404) and `api_service` (the service header the origin routes `/api/*` on; lets `kiorly.admin` use `kiorex.admin`, so no Caddy change). Stack fix: `static_sites_out` uses `one(concat(splat))` instead of `try()`, because `try()` made the whole site map unknown as soon as a new site existed (broke for_each keys of the CDN 5xx alarms).
New: `kiorly.marketing` (test.kiorly.com, bucket `kx-test-site-kiorly-marketing-990597228737`, distribution E15BCBE1TTZP1L, rewrite directory, no API) and `kiorly.admin` (admin.test.kiorly.com, bucket `kx-test-site-kiorly-admin-990597228737`, distribution EQGFK1VR1MHT5, `/api/*` to the Kiorex API), each with bucket, policy, OAC share, A/AAAA alias records in the test.kiorly.com zone and a 5xx alarm; both use the existing ACM certificate for test.kiorly.com (wildcard level covers admin). In place: CI role policy and the four existing bucket policies (extra bucket and distribution ARNs, same content otherwise). The pending `volume_tags` drift on the data volume was excluded (`-exclude`) and stays unapplied.
**Why a second distribution:** the existing admin distribution holds only the kiorex.com certificate, so an alias for another domain cannot be added.

**Builds uploaded.** Kiorly site: `npm run build -w @kiorex/kiorly-site -- --env test` (mock lead form, noindex, "Preview build" strip; test does not require a lead endpoint), HTML `max-age=300`, assets immutable. Ops console: platform tree at `753dc6c`, built with the regenerated `ops.build.env` (now carries `VITE_KIORLY_ADMIN_HOSTS=admin.test.kiorly.com`); the same build was uploaded to BOTH admin buckets (the kiorex host also now carries the edition code, no visible change there). CloudFront invalidated on all three.
**Passport.** `KX_CLIENT_OVERRIDES_JSON` in `/kx/test/passport`: only `kiorex-ops` changed (adds `https://admin.test.kiorly.com/auth/callback` and post-logout `/`); secrets of the other clients kept as they were. Applied with the SSM deploy document (`KX_FORCE`): only Passport (and Caddy, by design) recreated.
**Registry.** `kiorly.marketing` status reserved -> planned (note updated); validator OK.

| Check | Result |
|---|---|
| https://test.kiorly.com/, /ar/, /en/, /en/plans/ | 200; unknown page 404 (own 404 page); `x-robots-tag: noindex, nofollow`, HSTS; no localhost in the pages |
| https://admin.test.kiorly.com/ and `/api/v1/health/live` | 200; API same-origin 200 `{"status":"ok"}` |
| Passport `/auth` for kiorex-ops with the Kiorly callback | 303 (accepted); an unregistered host 400 |
| Headless browser, admin.test.kiorly.com | tab title "Kiorly Admin" (Kiorly edition); redirects to Passport, returns to `/auth/callback` on the Kiorly host (the pane's existing SSO session is the non-ops owner persona, so the app then shows "No access", same as on admin.test.kiorex.com) |

### Demo data and the e2e suite (27 Nov 2026, evening)

Still no secret values here. No service was redeployed in this step (the platform release image is unchanged, `2958d42c`); only a one-shot seed container was run next to it. The Clinic stack was not touched.

1. Platform trimmed demo seed (`npm run db:seed:demo:deployed`, kiorex-platform commits e955882 and 5e97d19): built from `Dockerfile.seed` as `kx-test/platform:seed-5e97d19` (arm64, pushed to ECR next to the earlier seed tags) and run on the host over SSM: `docker run --rm --network kx-test_default --env-file /opt/kx/env/platform.env -e DEMO_SEED_ALLOWED=true -e KIOREX_ENV=test --entrypoint node <image> dist-seed/prisma/demo/seed-deployed.js`. First run created 12 patient profiles, 8 LIVE demo providers (4 clinic organisations), 15 bookings with deposits and 25 ledger transactions, 4 reviews, 12 commission claims (ONLINE, CASH, CASH_TRANSFER with BANK_TRANSFER, INSTAPAY and CARD_TERMINAL; PENDING, CONFIRMED, DISPUTED, REVERSED, WAIVED) and 2 collection runs; the second run (after the partner-client fix) added 8 pharmacy orders and 8 lab bookings from the live partner catalogues and changed nothing else (idempotent). Everything is in `DemoMarker`. No gate evidence, no product keys, no secrets were written. The patient search stays empty because `market.eg.live` is a human gate (see below).
2. Verified: ops console providers list, order monitors, finance and commissions (finance role) show the data; `GET /api/v1/admin/providers`, `/admin/commissions/{summary,claims,runs,settlement-statement/demo_dt_1}` answer with it; the patient web shows the demo patient's pharmacy order and Past appointment; `GET /api/v1/search/providers?q=Demo` is empty and `GET /api/v1/providers/demo_dp_3` answers 403 FEATURE_DISABLED (`market.eg.live`, AWAITING_GATE).
3. Passport TOTP: the demo seed had enrolled the ops accounts (+201000009001, 9002, +201000000099) with the PUBLISHED deterministic dev TOTP secrets (public repository). Replaced by generated secrets stored only in AWS Secrets Manager `/kx/test/e2e` (`e2e/kx-test/scripts/provision-e2e-secrets.sh`; the host reads the secret with its own role, nothing secret in the SSM command text). The two demo OWNER accounts (+201000002007 Pharmacy, +201000002010 Lab) got the Passport `owner` role and a generated TOTP so they can produce an MFA claim.
4. Pharmacy owner 403 on `/auth/me` explained: production MFA rule for privileged roles (see `e2e/kx-test/README.md`, section "Privileged roles"). Lab owners hit the same rule. No product or Passport rule was changed.
5. Not done on purpose: the IdP's `/dev/reset-rate-limits` was not used (OTP limits are a security control); Pharmacy and Lab APIs still send no `X-Robots-Tag` (needs a Caddy change and a redeploy of the edge, left for the founder's go-ahead).
6. Finding (not fixed, needs the edge): Passport's per-IP OTP limit (20 per hour) sees the CloudFront edge address (`otp_send_log.ip` = 3.172.97.x), so all visitors behind one edge share a bucket. Needs Caddy to trust CloudFront's `X-Forwarded-For` plus `KX_TRUST_PROXY=true` on Passport (a Passport and edge redeploy, founder's go-ahead).

### Clinic on https://clinics.test.kiorly.com and wired to Passport and the platform (27 Nov 2026, founder-approved change of the live Clinic)

No secret values here. The real organisation Dr Ahmed Shall keeps its CURRENT sign-in method (per-organisation default stays PASSWORD; nothing is switched); the legacy host https://d92iz83i79c05.cloudfront.net/ is never changed or removed.

#### Plan (written before any change)
Read-only findings:
- Clinic reads Passport config from env only (`apps/api/src/auth/kiorex-oidc.port.ts`): `KIOREX_OIDC_ISSUER` (unset = off), `KIOREX_OIDC_CLIENT_ID` (default `kiorly-clinic`), `KIOREX_OIDC_CLIENT_SECRET` (by reference), redirect from `APP_WEB_URL` / `WEB_PUBLIC_ORIGIN`. CORS: `CORS_ALLOWED_ORIGINS` (unset today = legacy reflect-any). Hosts: `host-config.ts`.
- Live App Runner env today: no Passport, no CORS list, no Kiorex URLs, no web origin. The service, its env and the legacy distribution are owned by the Clinic CDK stack and redeploy on every push to Clinic `main`: a manual change would be reverted. So every Clinic env var goes in the CDK stack (Clinic repo, both branches), secrets by reference from Secrets Manager `/kx/test/clinic`.
- Legacy distribution E1DE0H2K3M17YL: default behaviour S3 (OAC) with an SPA rewrite function, `/api/*` to App Runner; no alias, default certificate; the web bucket policy is CDK-owned. Marketplace routes (`/marketplace/v1/*`, the signed Kiorex partner API) are NOT reachable through it.
- FINDING: the Clinic App Runner uses a VPC connector in public subnets without public addresses and the VPC has no NAT: the API cannot reach the internet (Passport discovery and token exchange, Kiorex API, webhooks). Outbound internet is a prerequisite for any wiring.
- The Passport side already holds the `kiorly-clinic` client (registry-emitted, redirect URIs for clinics.test.kiorly.com, the legacy host and nurse, back-channel logout on the clinics host); no Passport change needed. The platform bag already holds the Clinic marketplace client and webhook secret, but `KIORLY_BASE_URL` pointed at the non-existent gateway `api.test.kiorly.com/clinics/...`.
Decisions:
1. RDS snapshot first: `clinic-pre-passport-wiring-20261127`.
2. OpenTofu (module `infra/tofu/modules/clinic_link`, used from `envs/test/clinic_link.tf`): a NEW distribution (the legacy one is CDK-owned and its bucket policy would be reset) with alias `clinics.test.kiorly.com`, default behaviour chained to the legacy distribution, `/api/*` and `/marketplace/*` straight to the same App Runner origin; existing ACM certificate (us-east-1, DNS-validated, covers `*.test.kiorly.com`, so no new certificate); A/AAAA alias in the `test.kiorly.com` zone; NAT gateway (new /28 secondary-CIDR subnet) as default route of the two public route tables (imported, updated in place).
3. Clinic code (both branches): env-driven wiring in the CDK stack from `infra/config/kx-test.json` (generated from the registry), instance-role read access to `/kx/test/clinic`, and an opt-in boot step that registers the platform's marketplace client in the Clinic DB from env. Deploy through the existing GitHub Actions workflow.
4. Platform: registry `KIORLY_BASE_URL` for the Clinic points at `<clinic host>/marketplace/v1`; env re-render on the host with a normal deploy (platform image unchanged).
Stop conditions: any destroy or replacement of Clinic, RDS or App Runner in a plan; Clinic `/api/v1/health/ready` not 200.

#### Steps
1. RDS snapshot `clinic-pre-passport-wiring-20261127` (instance kiorly-clinics-management-postgres..., db.t4g.micro): taken before any change.
2. OpenTofu (`envs/test/clinic_link.tf`, module `modules/clinic_link`), targeted applies, reviewed plans: phase 1 = 11 added, 0 changed, 0 destroyed (distribution `EKVAOEKHSUZ1E` with alias `clinics.test.kiorly.com`, response-headers policy noindex, A and AAAA alias records in the `test.kiorly.com` zone, secondary CIDR `10.1.0.0/28` on the Clinic VPC with a NAT subnet, route table, EIP and NAT gateway `nat-02829358e83dd5986`). The two default routes of the CDK-owned public route tables were imported into the state and updated in place from the internet gateway to the NAT gateway (phase 2 = 0 added, 2 changed, 0 destroyed). Certificate: the existing ACM certificate in us-east-1 (DNS-validated, covers `test.kiorly.com` and `*.test.kiorly.com`) is reused, so no new certificate. Nothing of the Clinic (legacy distribution, App Runner, RDS, bucket) was touched by tofu. Checked after each phase: legacy host `/` and `/api/v1/health/ready` 200; new host 200, SPA deep link `/login` 200, `/marketplace/v1/providers` unsigned 401 (reaches the Clinic API).
   Cost and drift to know: the NAT gateway is about 35 USD per month plus data (single AZ). The two public route tables belong to the Clinic CloudFormation stack, which only rewrites them if its own route resources change; if a future CDK change ever resets them the Clinic API loses outbound internet (Passport, Kiorex) but nothing else; `tofu apply` in `envs/test` restores them.
3. Secrets Manager `/kx/test/clinic` (generated or copied by script, never printed): `KIOREX_OIDC_CLIENT_SECRET` (same value as the `kiorly-clinic` client of Passport, which was already registered by the registry-emitted overrides with redirect URIs for the clinics host, the legacy host and nurse, post-logout and the back-channel logout on the clinics host: no Passport change or restart was needed), `KIOREX_OUTBOX_WEBHOOK_SECRET` (the platform's webhook secret), `KIOREX_MARKETPLACE_CLIENT_KEY` / `KIOREX_MARKETPLACE_CLIENT_SECRET` (the pair the platform signs marketplace requests with).
4. Registry and platform: `kiorex.api` `KIORLY_BASE_URL` now `{url:kiorly.clinics}/marketplace/v1` (the old gateway host never existed); the Clinic block gained `KIOREX_API_BASE_URL`, `KIOREX_PATIENT_WEB_URL`, `WEB_BASE_URL`; new generator `_docs/registry/emit-clinic-config.mjs`. The platform env file is rendered with the bag AFTER the registry file, so the bag key `KIORLY_BASE_URL` in `/kx/test/platform` was updated too (only that key). Deployed WITHOUT `deploy.sh` (it would have shipped another agent's uncommitted compose and Caddy edits): the current release in the deploy bucket was copied, only `urls/platform.env` replaced, new release id `20261127T...-clinicwire`, SSM `kx-test-deploy` mode apply. Platform recreated; all hosts 200 afterwards.
5. Clinic code (both branches, no `[skip ci]`): kiorex `70294d9d`, main `ff714fcc`: `infra/src/env-wiring.ts` + `infra/config/kx-test.json` (generated, no secrets), instance-role read access to `/kx/test/clinic`, App Runner env vars and `runtimeEnvironmentSecrets` by reference, `MarketplaceClientBootstrapService` (registers the platform marketplace client in the Clinic DB from env at boot; the Clinic had none, and there is no admin screen for it). Tests: 4 + 5 new unit tests, CORS, OIDC config, host-literal tests, infra tests (10) and API typecheck green; GitHub Actions "Deploy to AWS" run `45994326124` green (CI, CDK deploy full, seed, smoke). App Runner update took about 10 minutes; the legacy host answered 200 throughout except two 503 samples (a few seconds) at the traffic switch.
   App Runner env now: `APP_WEB_URL`, `WEB_PUBLIC_ORIGIN`, `WEB_BASE_URL` (clinics host), `KIOREX_OIDC_ISSUER`, `KIOREX_OIDC_CLIENT_ID`, `CORS_ALLOWED_ORIGINS` (registry list: admin, app, clinics, legacy CloudFront, labs, nurse, pharmacies on kiorly; leaves the reflect-any legacy CORS mode), `KIOREX_OUTBOX_WEBHOOK_URL`, `KIOREX_API_BASE_URL`, `KIOREX_PATIENT_WEB_URL`, `KIOREX_WIDGET_BASE_URL`, `KIORLY_HOME_ORIGINS`; secrets by reference: the four above. The feature-flag control plane is deliberately NOT wired (kx-test has no Clinic flag product key; the Clinic keeps its local flag layers).

#### Verification (e2e/kx-test/tests/07-clinic-wiring.spec.ts, read-only against the live Clinic)
- Both hosts: SPA, deep link, `/api/v1/health/ready` 200; canonical host noindex; unsigned marketplace 401.
- CORS: both Clinic hosts and the Pharmacy host answered on preflight, an unknown origin gets nothing on both hosts.
- Passport: `GET /auth/kiorex/config` enabled with `defaultMethod PASSWORD` on both hosts (an organisation without its own choice keeps the password preselected: the login page shows both tabs, Password selected); authorization URL uses the canonical callback and Passport answers 303 (legacy callback also accepted, a foreign host refused 400); browser run: Clinic login, Passport (SSO session), back on `clinics.test.kiorly.com/auth/kiorex/callback`, server-side code exchange through the NAT, unlinked identity told to use the password link flow (proves discovery, token endpoint and ID token validation work from App Runner).
- Platform to Clinic: signed `GET /providers` 200 (3 LIVE demo listings of the demo organisation "Nile Family Clinic"/"Pyramids Heart", NOT the real organisation) and `GET /clinics/:id/slots` 200 with 120 slots; ops `POST /admin/providers/sync?full=true` 200 and the two synced demo doctors (Dr Karim Adel, Dr Mona Fahmy) are listed LIVE in the platform; the platform's periodic sync now runs against the Clinic.
- NOT done (see the report): a throwaway Clinic organisation and a patient booking. Public signup needs a real WhatsApp OTP (mock mode keeps the code in a dev inbox that production hides), the Platform tab needs a platform-admin credential (not used: the documented demo credential must not be guessed on a live system), and the Egypt market gate `market.eg.live` is a human gate. No hold, booking, organisation or sign-in default was written. Findings for the founder: the CI smoke script and the Clinic docs publish demo credentials (`admin@drahmedshall.com`, `superadmin@kiorly.com`) of accounts that exist on the live Clinic; Passport's per-IP code limit (edge address) was exhausted during the suite runs.

#### Full suite (`npx playwright test -c e2e/kx-test`, 27 Nov 2026, 17:33 to 17:41 local)
72 passed, 10 failed, 2 skipped (84 tests; the first full run earlier had 78 passed, 7 failed, 2 skipped). Every failure is a Passport sign-in that never got its code box (`#code`): Passport's per-IP one-time-code limit (20 per hour, keyed on the shared CloudFront edge address, the known finding above) refused the phone step ("Too many requests from your network"), mostly for the specs that need a fresh phone sign-in (ops, patient, pharmacy, privileged MFA, and the one Clinic browser test whose saved SSO session had expired). The limit was NOT reset (a security control). All 07-clinic-wiring tests that need no new code pass (hosts, CORS, Passport config and authorization URL, signed providers and slots); the Passport browser chain test passed in an earlier run (19 passed, 1 skipped) when a saved session existed. Re-run once the other agent's Caddy and Passport edge fix (trust CloudFront `X-Forwarded-For`, `KX_TRUST_PROXY=true`) is deployed.

### Kiorly index page, join requests (leads) module and both admin consoles (28 Nov 2026)
No secret values here. The Clinic stack was not touched; no tofu was applied; no Secrets Manager value was changed. Deployed with `infra/tofu/deploy/scripts/deploy.sh` run from a clean checkout of the workspace commit (not the shared working tree, which held another agent's in-flight compose change), the site and ops builds synced with `aws s3 sync`.

| What | Artefact |
|---|---|
| Platform API (new leads module, migration `20270312090000_site_leads`: three new tables `Lead`, `LeadEvent`, `LeadSetting`, nothing altered) | image `kx-test/platform:daac2ae8` (kiorex-platform `daac2ae`, built from a clean worktree, arm64). First `16424c91` was released, then replaced by `daac2ae8` for the CORS fix below. Releases `20261127T140204Z-8b1ff459` and `20261127T140914Z-9152bd77`; only `PLATFORM_TAG` changed |
| Kiorly site (single-page index, join form) | `kiorex-account` `apps/kiorly-site` built with `--env test` (lead endpoint from the registry), synced to `kx-test-site-kiorly-marketing-990597228737`, old multi-page directories removed, CloudFront `E15BCBE1TTZP1L` invalidated |
| Ops console (Join requests pages) | platform `daac2ae` `apps/ops` (vite build, `ops.build.env`, one build for both host families) synced to `kx-test-site-kiorex-admin-990597228737` AND `kx-test-site-kiorly-admin-990597228737`, assets immutable, HTML `no-cache`; CloudFront `E3QZ8P1W9X4CC` and `EQGFK1VR1MHT5` invalidated |

Migration care (kx-test holds the real Clinic organisation's synced data): the platform database was dumped first with `pg_dump -Fc` to `/srv/kx/backups/platform-pre-leads-20261127T135220Z.dump` on the host (about 0.6 MB, 1059 objects, `pg_restore -l` readable); the migration is additive only; the API container ran it at start (62 migrations before, `20270312090000_site_leads` last, `Lead` empty); the jobs container does not migrate.

Finding and fix (CORS): the first release did not give the site origin CORS access although the registry list had it: the rendered `/opt/kx/env/platform.env` carries `CORS_ORIGINS` twice, the registry line and then a line from the secret bag `/kx/test/platform`, and the later line (the bag, older value) wins. Changing a secret value was NOT done (not in the approved scope). Instead the join endpoint got its own route-scoped CORS (`apps/api/src/leads/leads-cors.ts`) driven by the new registry variable `LEADS_PUBLIC_ORIGINS` (which the bag does not override), and the API-wide list is unchanged. FOUNDER/PILOT NOTE: remove or refresh the `CORS_ORIGINS` key in the `/kx/<env>/platform` bag so the registry list is the only source.

Mistake to know about: while stopping my own local preview server I ran a broad `pkill -f preview-cli.ts` once (the workspace rule is to kill only PIDs you started). It matched only my own site preview process; nothing else was affected as far as could be seen.

Verification (live hostnames):
- `https://test.kiorly.com/`, `/en/`, `/ar/` 200; old paths (`/en/clinics/`) 404 with the own 404 page; `x-robots-tag: noindex, nofollow`, HSTS; the page carries `data-endpoint="https://api.test.kiorex.com/api/v1/public/leads"` and no localhost.
- `GET https://api.test.kiorex.com/api/v1/public/leads/config` 200 (`cache-control: public, max-age=60`); preflight `OPTIONS /api/v1/public/leads` with `Origin: https://test.kiorly.com` 204 with the allow headers (`content-type, idempotency-key`); the same preflight with `Origin: https://evil.example.com` 204 without any allow-origin; `GET /api/v1/admin/leads` without a token 401; `/api/v1/health/ready` 200.
- `https://admin.test.kiorly.com/` and `https://admin.test.kiorex.com/` 200, new `assets/index-K3kP61QF.js` with the Join requests pages.
- Live Playwright `e2e/kx-test/tests/10-site-leads.spec.ts`: see the end of this section.
- Live Playwright `e2e/kx-test/tests/10-site-leads.spec.ts` (run against the deployed hosts, 28 Nov 2026): the first four tests PASSED (public config and CORS for the site origin only, preflight; the single-page site in EN and AR with the live endpoint; a real five-step form submission that returned a `KL-XXXXXXXX` reference and wrote a lead tagged as test; API replay with the same key returns the same reference, a different body is refused 409, bad input 400 with per-field codes, honeypot answered like a success and stored nothing, 413 on a 20 KB body). The admin half (ops_admin in the Kiorex console, super_admin in the Kiorly console, CSV export, role limits, test-data removal) did NOT run: the Passport sign-in could not start because the per-IP one-time-code limit of this workstation was exhausted (the `#code` field never appeared; the limit is a security control and was not reset). The admin screens are covered by the Ops Playwright run against a local API stub (`apps/ops/playwright.leads.config.ts`) and the API by integration tests, but a live sign-in check of both consoles is still open: re-run `npx playwright test -c e2e/kx-test 10-site` after the hourly window.
- Clean-up: the three test leads the live run created (all `isTest`, names `[TEST] E2E ...`) were removed from the kx-test database by reference with one SQL statement over SSM (the console's super-admin removal needs the sign-in that was blocked); `Lead` is empty again. No other row was touched.

### Markets release: organisation country fixed for life, Kiorly admin Market launch (27 Nov 2026, evening; ADR-060)
No secret values here. No tofu was applied, no Secrets Manager value changed, no DNS or CloudFront configuration changed (only invalidations after the static upload). The Clinic was deployed through its normal pipeline (push to `main`), as the founder's Clinic rules require.

| What | Artefact |
|---|---|
| Clinic (`kiorex` and `main`) | commits `6503038e` (kiorex) and merge `fe038972` (main), `Deploy to AWS` run 46016176739, CI test green, deploy green (about 22 min). Migration `20270307090000_market_audit_second_approver` (additive: two tables, one column, triggers). RDS snapshot `pre-adr060-markets-20261127` (eu-central-1, instance `kiorly-clinics-management-postgres9dc8bb04-cz4plxjhruab`) taken and `available` before the push. No in-flight run before the push; nothing else pushed to Clinic `main` until it succeeded |
| Platform API | image `kx-test/platform:d347faa8` = origin/main `d347faa` (market work `6c35f66` + test fix) PLUS the unpushed leads CORS fix `daac2ae` cherry-picked, so the live leads fix is not regressed. Release `20261127T141914Z-61035aa3` (only `PLATFORM_TAG` changed; compose, Caddyfile and OTP guard identical to the previous release). Migration `20270311120000_market_immutable_triggers` (two triggers). Dump before: `/srv/kx/backups/platform-pre-markets-20261127T141825Z.dump` (607 KB, `pg_restore -l` 1081 entries) |
| Ops console (both admin hosts) | built from the same tree with the regenerated `ops.build.env` (`VITE_KIORLY_ADMIN_HOSTS=admin.test.kiorly.com`), synced to `kx-test-site-kiorex-admin-990597228737` and `kx-test-site-kiorly-admin-990597228737`, assets immutable, HTML `no-cache`; CloudFront `E3QZ8P1W9X4CC` and `EQGFK1VR1MHT5` invalidated; both host families serve the Market launch view |
| Pharmacy, Lab | committed (`45141df`, `85ce4a9`), NOT deployed (kx-test keeps `5c458fd6` and `a38ec5e6`); their migrations (`20270312090000_tenant_market_immutable`) apply with the next image |

Verification (live): platform and admin health 200 on both admin hosts, platform container `Up (healthy)`, migrations applied (`20270311120000_market_immutable_triggers` first in the list), both platform triggers enabled, all 11 `Provider` rows still market `EG`, Clinic `health/live` and `ready` 200 on both hosts, the signed `/marketplace/v1/markets` route answers 401 without credentials. Suite `npx playwright test -c e2e/kx-test 11-kiorly-markets`: 7 passed (list with readiness and the read-only Kiorex state, details, history, refusals and "nothing to change" answers without writing anything, super admin screen EN and AR, Kiorly ops read-only with 403 on every change). Suite `07-clinic-wiring` (read-only against the live Clinic and its real organisation Dr Ahmed Shall): 18 passed, 1 skipped (the fixme), including the ops provider sync now that the Clinic publishes `market`. The live specs wrote no Market row and no Clinic audit row; they left platform audit rows for the refused and no-op attempts (`kiorly.market.launch`, `pause`, `enable`).
Not done on purpose: no market was created, launched, paused or disabled on kx-test; the Kiorex gate `market.eg.live` was not touched.

### Kiorly Home hosted at app.test.kiorly.com, "Switch product" works (28 Nov 2026)
No secret values here. Problem: the Lab and Pharmacy web builds (VITE_KIORLY_HOME_URL = the registry host of `kiorly.app`) linked "Switch product" to `https://app.test.kiorly.com/signin?switch=1`, but Kiorly Home had never been hosted on kx-test (no DNS record, no distribution). The Clinic web build of kx-test carries no Home URL (the link renders nothing there; see Findings).

Registry: `kiorly.app` is now `status: live`, `live_envs: [test]` (the registry's own way to say "deployed for test"; every other env still reads it as planned). `validate-registry.mjs` OK.

OpenTofu (`envs/test`, targeted applies, plans reviewed first; a full plan also shows 8 harmless in-place S3 bucket-policy/IAM refreshes and the known data-volume tag drift, none of which were applied):
1. `terraform.tfvars`: `"kiorly.app" = { type = "static", with_api = false, idp_proxy = true }`. The default SPA rewrite already serves `/index.html` for any path without a dot (`/signin`, `/signin/lab`, `/signin/callback`), so no rewrite change was needed. Apply 1: 10 added, 0 changed, 0 destroyed (bucket `kx-test-site-kiorly-app-990597228737` with encryption, versioning, lifecycle, public-access block and OAC-only policy; distribution `E1OVD4ZLIWAK4P` with alias `app.test.kiorly.com` on the existing wildcard certificate; A and AAAA alias records in the `test.kiorly.com` zone; a 5xx alarm).
2. Passport's `/api/workspaces` answers no CORS preflight (the token endpoint does), and Home calls both through the same-origin path `/idp/*` by design. So the static_site AWS module gained an OPTIONAL per-site flag `idp_proxy` (default false, declared in the stack and in the three env variable files): an extra origin with `X-Kx-Service: kiorex.passport`, the behaviour `/idp/*` (no cache, all methods, AllViewer) and the viewer-request function `kx-test-idp-prefix-strip` that removes the `/idp` prefix. No other site changes (the origin router, Caddy, is untouched). Apply 2: 1 added (function), 1 changed (this distribution only), 0 destroyed.
3. Cost: no fixed cost (one more distribution and bucket inside the free tiers); `COSTS.md` counts updated.

Site: `kiorex-account/apps/kiorly-home/scripts/build-for-env.sh test <outDir>` (new; every origin from the registry through the `KX_ENV=dev` tier: issuer `passport.test.kiorex.com`, Home, Clinic/Pharmacy/Lab hosts as web and API origin, patient site; https only, no localhost, no dev panel). `npm run check:bundle` OK, kiorly-home unit tests 31 pass, the test bundle has no localhost or demo marker. Uploaded with `aws s3 sync --delete` (assets immutable, `index.html` no-cache, brand 1 day), the Apple association template (`.well-known`, carries a TODO team id) deliberately NOT uploaded; CloudFront invalidation `I8XMJD9FNQQUVPGZIMQSRCM12L`.

Passport and product APIs (nothing to change, verified): the `kiorly-home` client was already registered for the test hosts by the registry-emitted overrides (authorization request with `https://app.test.kiorly.com/signin/callback` answers 303, a foreign redirect 400); Pharmacy and Lab get `KIORLY_HOME_ORIGINS` from the registry env file and the Clinic App Runner already has it (since the 27 Nov wiring). Handoff preflight (`OPTIONS /api/v1/auth/handoff/login`) with Home's origin answers 204 with `access-control-allow-origin: https://app.test.kiorly.com` on `clinics`, `pharmacies` and `labs`; a foreign origin gets no allow header. No Clinic change, no RDS snapshot, no secret changed.

Verification (live hosts, 28 Nov 2026; `e2e/kx-test/tests/13-kiorly-home.spec.ts`, 7 tests, all passed; with `01-edge`, `04-lab`, `04-pharmacy` 59 passed): `/signin`, `/signin/lab`, `/signin?switch=1` and `/signin/callback` answer 200 `text/html` with `x-robots-tag: noindex`; the bundle holds the kx-test hosts and no localhost; the `kiorly-home` client accepts `https://app.test.kiorly.com/signin/callback` (303) and refuses a foreign redirect (400); `/idp/jwks` 200, `/idp/api/workspaces` 401 without a token, `/idp/token` with a bad code 400 (all reach Passport); handoff preflight allows Home's origin only on the Clinic, Pharmacy and Lab hosts; in a real Chrome the Lab and Pharmacy login page "Switch product" link opens Home with the four tiles and the switch note; a Passport sign-in for the Lab tile (the synthetic lab technician persona, saved SSO session reused when alive, otherwise one phone code) ends in the Lab shell. Not done on purpose: the Password method on Home (no credential was typed; on kx-test Pharmacy and Lab run `AUTH_MODE=oidc`, so `POST /auth/handoff/login` answers 404 `LOCAL_LOGIN_DISABLED` and Home falls back to Passport; only the Clinic can accept it), the Nurse tile and the Clinic tile sign-in (the Clinic's real organisation was not touched).
Findings: (1) the Clinic web build of kx-test has no `VITE_KIORLY_HOME_URL`, so its login page shows no "Switch product" link; fixing it needs the Clinic web build step (CI workflow), outside this change. (2) The workstation resolver cached the missing host for about 15 minutes after creation (SOA negative TTL); public resolvers answered at once. The spec accepts `KX_E2E_HOST_RESOLVER_RULES` (Chrome host mapping) for that case.

### Kiorly site UI/UX fixes (28 Nov 2026)

`kiorex-account` `40f8aa2` built in a clean worktree with `--env test` (registry file passed explicitly), synced to `kx-test-site-kiorly-marketing-990597228737` (assets immutable, HTML `max-age=300`, `--delete`), CloudFront `E15BCBE1TTZP1L` invalidated (`IC2HZU12U3IU94AX0ETD5QAN7Q`). Arabic connection diagram mirrored, phone diagram, illustration label fixes, touch targets; see `_docs/design/UI_UX_REVIEW.md`. No tofu apply, no secrets.

### Dual sign-in on kx-test: Pharmacy and Lab `AUTH_MODE=both`, automatic Passport binding, unified login (28 Nov 2026, ADR-061)
No secret values here. Founder-requested; the real Clinic organisation was not touched; no tofu was applied.

**Releases.** Backups first (`pg_dump -Fc`, `pg_restore -l` read back): `/srv/kx/backups/lab-pre-dualsignin-20261127T224443Z.dump` (705 entries) and `pharmacy-pre-dualsignin-20261127T224443Z.dump` (574). Images (arm64, ECR `kx-test/*`) built from clean worktrees: pharmacy-api `9f052f3` then `8343727`, lab-api `de84030` then `e195164` (the Lab migration `20270313090000_staff_password_sign_in` is additive: nullable hash, counters, reset-token table, one enum value; applied on boot, `/health/ready` 200). Release path: `deploy.sh test --tag pharmacy-api=... --tag lab-api=...`.
**How the mode is set (registry, not a flag, not the secret bag).** `_docs/registry/service-url-registry.yaml` environment `test` carries `provider_sign_in: both` and `provider_phone_link: "true"`; every other environment falls back to `oidc` / `false` and the validator refuses `both` on prod. `deploy.sh` writes `PHARMACY_AUTH_MODE`, `PHARMACY_PHONE_LINK`, `LAB_AUTH_MODE`, `LAB_PHONE_LINK` into `release.env`; `docker-compose.yml` sets `AUTH_MODE` and `OIDC_PHONE_LINK` in `environment:` which wins over the env file and therefore over a stale value in the secret bags `/kx/test/pharmacy` and `/kx/test/lab` (those bags still contain `AUTH_MODE=oidc` and `OIDC_PHONE_LINK=true`; an attempt to edit the bags was refused by the permission layer and was not worked around; they can be cleaned later). Incident: another agent's concurrent platform release (`dc03a95a`) was built from a compose file without these lines and silently put the sites back on `oidc`; the change was committed (workspace `10460e2`) and the release repeated, after which `/auth/config` answered `localLogin:true` with Passport on both hosts.
**Safety finding fixed.** The Pharmacy demo seed had given the five seeded demo staff a password hash of the PUBLISHED demo password. With password sign-in on, `cashier@demo.kiorly.local` would have signed in on the public host. The five hashes were set to NULL on kx-test (one `UPDATE`, rows counted, 5; the published demo password then answered 401) and the demo seeds now set no password on any deployed environment (`demoPasswordHash`, unit-tested). The Lab has no seeded passwords (0 of 9).
**Static.** Pharmacy web, Lab web (built with `VITE_KIORLY_HOME_URL=https://app.test.kiorly.com`) and Kiorly Home (registry build, `check:bundle` clean) uploaded, CloudFront invalidated (I4W9VDH3..., ID615BWW..., IAXAP18U...; the Lab and Pharmacy ones repeated once for the Home URL and the organisation prefill fix). The Clinic web came from the normal `main` deploy (run 46078214147, success; no migration, no snapshot needed).
**Live proof (`e2e/kx-test/tests/14-dual-login.spec.ts`, 12 tests, three phone codes).** Pharmacy, Lab and Clinic login pages show Passport and e-mail + password; wrong password and unknown e-mail give the same message; throwaway standalone organisations `[TEST] KX Dual Pharmacy/Lab <tag>` created by `npm run org:create:dist` inside the containers (owner phone recorded, first staff with a random password; tagged `DemoMarker` batch `e2e-dual-login`); Pharmacy cashier and Lab technologist sign in with e-mail + password; each standalone OWNER signs in with Passport right after creation (one code each) and the staff row is bound (`subject` set, checked read-only) with no manual step; Pharmacy self sign-up continues with Passport and the claim binds the owner; Kiorly Home Password method signs in to Pharmacy, Lab and the tagged throwaway Clinic organisation. Staff of the throwaway organisations are deactivated at the end of the run; the organisations stay tagged for the founder's `demo-data:remove` (which removes ALL tagged demo data, so it was not run). Existing specs 04-lab, 04-pharmacy, 06, 07 (updated for the new card), 13 pass.

### Subscription plans on the Kiorly landing page (28 Nov 2026)
No secret values here. No tofu applied, no Secrets Manager or DNS change.

| What | Artefact |
|---|---|
| Platform API (public plans API, admin Plans API, table `SitePlanSetting`, additive migration `20270313090000_site_plan_setting`) | image `kx-test/platform:dc03a95a` (kiorex-platform `dc03a95`, built from a clean worktree, arm64), `deploy.sh test --tag platform=dc03a95a` from a clean checkout of the workspace commit (the shared tree held another agent's compose change). Release `20261127T225609Z-49a1241d`; another agent released `20261127T225730Z-cfea0af3` right after with the same platform tag (about 40 s of 502 while containers restarted). Dump before: `/srv/kx/backups/platform-pre-plans-20261127T225524Z.dump` (703 KB, 1084 entries). |
| Clinic (`kiorex` de725d13, `main` a730eb8c, cherry-picked: the branches differ in hash) | signed route `/marketplace/v1/plans`; no migration, no port/CI/infra change; pushed to main after the in-flight runs finished; route answered 401 unauthenticated once deployed. No RDS snapshot (no migration). |
| Ops console (both admin hosts) | platform `dc03a95` built with the regenerated `ops.build.env`, synced to both admin buckets, CloudFront `E3QZ8P1W9X4CC` and `EQGFK1VR1MHT5` invalidated; `/kiorly-plans` in both editions |
| Kiorly site | kiorex-account `cd9c1f8` built with `--env test` (plans endpoint from the registry), synced to `kx-test-site-kiorly-marketing-990597228737`, `E15BCBE1TTZP1L` invalidated twice |

Verification (live): `GET https://api.test.kiorex.com/api/v1/public/plans` 200, `max-age=60`, CORS only for `https://test.kiorly.com` (preflight 204, GET/OPTIONS), POST 404, bad market 400. Live spec `e2e/kx-test/tests/15-landing-plans.spec.ts`: 8 passed (public contract and CORS, landing page equals the API in EN and AR, neutral fallback when blocked, roles, Plans screen for ops and super admin, price preview writes nothing, Lab wording change shown within the cache window and restored, Clinic plan reorder shown and restored). Passport codes: one per persona (super admin, ops) per run.
Live changes made and undone: Lab Lite wording tagged then restored; Clinic plan sortOrder moved then restored (verified equal). No price was published on the live Clinic (real organisation; covered by integration tests). Findings: the seeded Clinic ANNUAL prices look inconsistent (Pro 999, Clinic 3499 at or below monthly); the page prints them as stored: founder to confirm and correct in the Plans screen.

### Join-request matrix test, Start onboarding helper (28 Nov 2026)
No secret values here. No tofu applied, no Secrets Manager value changed, no migration, no DB dump needed (no schema change). Platform image untouched (`PLATFORM_TAG` stays what the other release set).

| What | Artefact |
|---|---|
| Temporary lead limits (release `20261127T223601Z-2873427d`, `deploy.sh test` from the compose in git plus the test override) | `LEADS_RATE_IP_PER_10MIN=80` and `LEADS_RATE_IP_PER_DAY=500` set in `compose/test/docker-compose.override.yml` for the platform API only. Reason: the defaults (6 per 10 minutes, 20 per day per visitor address) were already exhausted by earlier test runs (a valid submission answered `429 RATE_LIMITED retryAfterSec 5067`), and the 18-case matrix needs 18 accepted submissions per run. Phone (3 per day), invalid input (30 per 10 minutes) and global (300 per hour) limits were NOT changed. |
| Limits restored (release `20261127T233004Z-cfea0af3`, compose and Caddyfile byte-identical to the previous release, only the override line changed) | The override is back to `LOG_LEVEL: debug` only; the container has no `LEADS_RATE_*` variable again; platform-api `Up (healthy)`, other containers not restarted; a valid submission now answers 429 with `retryAfterSec` (the day counter is full from the matrix runs) and `GET /public/leads/config` 200. |
| Ops console (both admin hosts), platform commit `26c69d3` built from a clean worktree (not the shared tree, which held the plans agent's in-flight files) with the regenerated `ops.build.env` | synced to `kx-test-site-kiorex-admin-990597228737` and `kx-test-site-kiorly-admin-990597228737`, assets immutable, `index.html` no-cache, CloudFront `E3QZ8P1W9X4CC` and `EQGFK1VR1MHT5` invalidated. Adds the read-only **Start onboarding** button on a qualified, connected join request (opens Partner onboarding prefilled; creates nothing). |

Live tests (kx-test hosts, throwaway tagged leads, all removed by the super admin at the end of each run): `10b-site-leads-matrix.spec.ts` 18 of 18 passed twice (one earlier partial run each failed on a test expectation, not on the product), `10-site-leads.spec.ts` 8 of 8 passed. Passport codes used: 2 sign-ins (ops_admin, super_admin), reused across runs by the 11-minute session window.
Findings: (1) the public lead limits are per visitor address, so one workstation exhausts 20 per day with a handful of runs: a test-environment constraint, not a product bug (the limit worked and answered 429 with Retry-After; live proof both before and after the temporary raise). (2) The invalid-input limit (30 per 10 minutes) allows one matrix run per 10 minutes. (3) `e2e/kx-test/test-results` is shared by every Playwright run of this config: a second agent's run deleted the first run's trace files mid-test (`ENOENT .playwright-artifacts-0`); run with `--output=<own dir>` when two agents test at once.

### Pharmacy and Lab follow the Passport MFA policy (28 Nov 2026)
No secret values here. No tofu applied, no Secrets Manager value changed, no migration, nothing recorded or enabled in the MFA policy (it stays OFF, version 8, no rules).

| What | Artefact |
|---|---|
| Passport | image `kx-test/passport:2ce2134` (kiorex-account `2ce2134`, clean worktree, arm64): new unauthenticated `GET /.well-known/kiorex-mfa-policy` (per organisation type and role hint, no person, no organisation id). A later release by another agent moved the tag to `f4e8693`, which contains it (`merge-base` checked; the endpoint answered after that release). |
| Pharmacy API | `kx-test/pharmacy-api:3f3f8f8`: the privileged-role MFA check and the password refusal ask the policy (fail closed). |
| Lab API | `kx-test/lab-api:adca31c`: same for the Lab. |
| Release | `deploy.sh test --tag passport=2ce2134 --tag pharmacy-api=3f3f8f8 --tag lab-api=adca31c`, release `20261128T010910Z-05a933b8`; the live compose and `release.env` were read first (byte-identical compose, the other tags kept). No DB dump needed (no migration). The Lab container restarted once by itself about 20 minutes after (restart count 1, healthy); not caused by this release. |

Live proof (no policy change): `e2e/kx-test/tests/14-dual-login.spec.ts` 13 of 13 (a NEW standalone Pharmacy owner, a NEW standalone Lab owner and a Pharmacy self sign-up owner sign in with Passport and no authenticator, `/auth/me` 200 and OWNER, the public coverage answer lists no mandatory role for pharmacy and lab; throwaway tagged organisations `e2e-dual-login`, staff deactivated at the end), `06-privileged-mfa.spec.ts` first test (a phone-code-only PHARMACIST gets 200). Passport codes used: about 9 (three runs of spec 14 while a test expectation and a CloudFront 504 during another agent's release were fixed, plus one for spec 06). `08-mfa-policy.spec.ts` (changes the live policy by maker-checker) was updated for the new rule and NOT run.
Private-stack proof of policy ON (never on kx-test): `e2e/scripts/mfa-policy-private-proof.mts`, 16 of 16: policy OFF -> owner works without an authenticator (Passport and password), policy ON by SQL in a throwaway Passport database -> old sessions `MFA_REQUIRED`, owner password `PASSPORT_REQUIRED_FOR_ROLE`, the next Passport sign-in shows the enrolment page that cannot be skipped, after enrolment the session carries the MFA claim and works; policy OFF again -> password works again. Both private databases and processes were removed afterwards.

### Join request WON creates a DRAFT onboarding request (28 Nov 2026)
No secret values here. No tofu, no Secrets Manager change, no lead-rate-limit override (3 submissions only).

| What | Artefact |
|---|---|
| Platform API | image `kx-test/platform:8995772a` (kiorex-platform `8995772`, clean worktree rebased on `6949c9a`, arm64); additive migration `20270315090000_lead_onboarding_request` (one new table, applied on boot, `/health/ready` ready). Dump BEFORE: `/srv/kx/backups/platform-pre-leadonboarding-20261128T013152Z.dump` (683 KB, 1087 entries read back). `deploy.sh test --tag platform=8995772a`, release `20261128T013208Z-2ee74779` (live compose and tags read first: identical compose, passport `f4e8693`, pharmacy `3f3f8f8`, lab `adca31c` kept). Another agent's release `20261128T013455Z-9f5c20eb` followed and kept `8995772a`; it caused one 504 burst while containers restarted. |
| Ops console (both admin hosts) | platform `8995772` `apps/ops` built from the clean worktree with the regenerated `ops.build.env` (`VITE_KIORLY_ADMIN_HOSTS=admin.test.kiorly.com`), synced to `kx-test-site-kiorex-admin-990597228737` and `kx-test-site-kiorly-admin-990597228737` (assets immutable, `index.html` no-cache), CloudFront `E3QZ8P1W9X4CC` and `EQGFK1VR1MHT5` invalidated (`ID97B8OYP8J4Q4HD6ZUVYTRK2W`, `I8AZL68RV5O3VE1NJ8PH8I9BYM`). |
| Role allow-list | `kiorly-roles.ts` (ADR-062) lists the draft routes for `kiorly_ops` and `kiorly_admin` (list, read, edit, create by lead, submit, cancel, reopen); approve and reject are not listed (super admin only). |

Live proof: `e2e/kx-test/tests/10c-lead-onboarding-draft.spec.ts`, 9 of 9: three throwaway tagged test leads (3 submissions, three phones), no draft before WON, one draft after WON (kind, mode, modules, market, contact REFERENCE only, assignee = lead owner), reopen WON to ONBOARDING to WON keeps the same draft (list count 1, manual create `created:false`), standalone lab draft unassigned, LOST lead has none (manual create 409 `LEAD_NOT_READY`), console EN and AR (Western digits, no overflow) lead to draft and back, ops submit, ops approve 403, a different super admin approves, no enrolment code and no connection request exists for the tag, reject needs a reason and reopens the same row, test removal (count first) deletes the drafts with their leads and a second count is 0. Passport sign-ins: ops_admin and super_admin sessions reused or signed in once each.


### Kiorex patient web: landing redesign, entry page and first-run onboarding (28 Nov 2026)
No secret values here. No tofu, no Secrets Manager change, no API or database change (no migration, no dump needed), nothing recorded in a gate or policy.

| What | Artefact |
|---|---|
| Patient web | kiorex-platform `26c8441` (+ `bbc9827`, the registry env emitter that adds `VITE_KIORLY_SITE_URL`; released a second time as `c93f6d4`, the 360/390 px overflow fix, `index.html` and `/` invalidated `IE0F9SOJON1V81XXN8IDIYPSOE`), built in a clean worktree on top of `8995772` with the registry-generated `web.build.env` (`VITE_OIDC_AUTHORITY`, `VITE_KIORLY_CLINICS_URL`, `VITE_KIORLY_SITE_URL=https://test.kiorly.com`), `scripts/build-frontends.sh web`, `check-release-bundle.sh` clean. Synced to `kx-test-site-kiorex-marketplace-990597228737` (assets immutable, `index.html` no-cache), CloudFront `E2LL663XIANQEF` invalidated (`IDYERL0AA89KLZ1KDVAJX3V26I`). |
| Live release check | before building: the live `index.html` (05:16) followed commit `b0b6448` (05:12), the newest web commit on `main`; the new build contains every commit on `main` at that moment, so nothing was rolled back. |

Live proof: `e2e/kx-test/tests/18-patient-onboarding.spec.ts` 5 of 5 (two phone codes: a NEW throwaway patient registered through the real Passport page and completed onboarding; the seeded patient signed in through the new entry page). The throwaway Passport account is tagged `data_class=DEMO` and its platform profile has a `DemoMarker` (batch `e2e-onboarding`); the global `demo-data:remove` sweep was NOT run (it would also remove the seeded personas). Contract with Passport: `_docs/integrations/PASSPORT_ENTRY_CONTRACT.md`. Review: `_docs/design/UI_UX_REVIEW.md`.

### Plan prices with a second approver: Clinic, Pharmacy, Lab (28 Nov 2026)
No secret values here. No tofu applied. One Secrets Manager change is STILL OPEN (below): the Pharmacy and Lab price connection is deployed but dormant until the founder sets it.

| What | Artefact |
|---|---|
| Backups first (`pg_dump -Fc`, `pg_restore -l` read back) | `/srv/kx/backups/platform-pre-planprices-20261128T013639Z.dump` (1094 entries), `pharmacy-pre-planprices-...` (574), `lab-pre-planprices-...` (710); `PlanPrice` held 0 rows in both products before the migration |
| Platform API (additive migration `20270314090000_kiorly_plan_price_proposals`: one table, append-only trigger, CHECKs; plus the leads agent's `20270315090000_lead_onboarding_request`, which was already part of the live tree) | image `kx-test/platform:fb98333`, built from a clean worktree (merge of kiorex-platform `a6d4808` and the other agent's then-unpushed live commits `1f0084c` `8995772`, so their live release was not rolled back; the same code is on origin `main` as `a8b2a64` after rebase) |
| Pharmacy | `kx-test/pharmacy-api:c3496f9` (additive migration `20270314090000_plan_price_versions`: five nullable or defaulted columns, two unique indexes, append-only trigger on `PlanPrice`) |
| Lab | `kx-test/lab-api:a650127` (same migration) |
| Release | `deploy.sh test --tag platform=fb98333 --tag pharmacy-api=c3496f9 --tag lab-api=a650127` from a clean worktree of workspace `ceff16d` (compose, Caddyfile and override byte-identical to the live release, checked by sha256; passport tag kept at the live `f4e8693`). **First attempt failed harmlessly**: I passed `KX_REGISTRY` without the `/kx-test` suffix, the host `docker compose pull` was refused for the passport image BEFORE `up`, so no container changed; corrected in a second release `20261128T013855Z-485228af`. Containers healthy afterwards, migrations present in all three databases. |
| Clinic (`kiorex` `a48d4206`, `main` `fcfa894f`, cherry-picked) | signed `POST /marketplace/v1/plans/:id/prices` publish now needs `approval { proposalId, proposedBy }` and a different actor (previews unchanged); no migration, no port, CI or infra change; no RDS snapshot needed. The `main` run (46093057300) is a normal full API deploy (about 20 minutes): see the handoff for its end state. |
| Ops console (both admin hosts) | merge tree `fb98333` with the regenerated `ops.build.env`, synced to `kx-test-site-kiorex-admin-990597228737` and `kx-test-site-kiorly-admin-990597228737`, CloudFront `E3QZ8P1W9X4CC` and `EQGFK1VR1MHT5` invalidated (`IHG677TFIIAAYDE1O5U8J5ON3`, `I25D3BFFG4P1WBQYHOOQ4PCQHY`). A later cosmetic commit (price rule note for super admins only) is on `main` but not deployed. |
| Registry | `kiorex.api` env gains `KIORLY_PLANS_ADMIN_PHARMACY_URL` and `KIORLY_PLANS_ADMIN_LAB_URL` (from `{url:kiorly.pharmacies}` and `{url:kiorly.labs}`), already in the live `urls/platform.env` |

**Open, needs the founder (Secrets Manager).** I did not write the credential: a write to a secret bag replaces the whole JSON value and was refused by the safety classifier of my session, and the brief did not name it. To switch Pharmacy and Lab prices on: generate one random pair (key at least 8 characters, secret at least 24) and add it to three bags, then run a normal release so the host re-renders the env files: `/kx/test/platform` keys `KIORLY_PLANS_ADMIN_CLIENT_KEY` and `KIORLY_PLANS_ADMIN_CLIENT_SECRET`; `/kx/test/pharmacy` and `/kx/test/lab` keys `KIOREX_PLANS_ADMIN_CLIENT_KEY` and `KIOREX_PLANS_ADMIN_CLIENT_SECRET` (the same pair in all three). Until then both product routes answer 404 (they do not exist), the Plans screen says the connection is not set up, the landing page shows no Pharmacy or Lab price, and the Clinic part works fully.

Verification (live, 28 Nov 2026): platform, Pharmacy and Lab containers healthy on the new tags; `GET /api/v1/public/plans` 200 with Clinic prices unchanged and Pharmacy and Lab `TO_BE_ANNOUNCED`; the product routes answer 404 (no credential), the Clinic route 401 unsigned. Live spec `e2e/kx-test/tests/16-plan-prices-maker-checker.spec.ts`: with the product connection unset the roles, preview, Clinic (propose, reject, withdraw, own-approval refusal, Clinic price rows identical before and after) and history tests passed (3 of 3 that ran; the five Pharmacy and Lab tests skip with the reason and fail instead when `KX_E2E_REQUIRE_PRODUCT_PRICES=1`); the Arabic screen test was fixed afterwards and NOT re-run live (my Passport code allowance was used). Throwaway values: none were published; the Pharmacy and Lab tests, once the connection is set, publish only in the unlaunched market ZZ with currency XTS (append-only rows stay as inert history) and never touch the Clinic prices or market EG.

### Kiorly-only roles and role dashboards (28 Nov 2026; ADR-062)
No secret values here. No tofu applied (Cognito `custom:kx_roles` is a free string, nothing to plan), no Secrets Manager value read or written except the e2e bag `/kx/test/e2e` (three new TOTP keys for throwaway accounts, by `e2e/kx-test/scripts/provision-role-accounts.sh`), no DNS change, no migration (roles live in the Passport `accounts.roles` JSON column and the audit chain; the platform has no schema change).

| What | Artefact |
|---|---|
| Backups first (`pg_dump -Fc`, `pg_restore -l` read back) | `/srv/kx/backups/platform-pre-rolesplit-<UTC>.dump` (1087 entries, 683 KB) and `passport-pre-rolesplit-<UTC>.dump` (152 entries, 175 KB) |
| Platform API (guard, allow-list, route-table test) | image `kx-test/platform:6949c9a6` (kiorex-platform `cea5644` + `6949c9a`), built arm64 from a clean worktree, released with `deploy.sh test --tag platform=6949c9a6 --tag passport=571bce2` from a clean workspace checkout (compose, Caddyfile, guard script and override byte-identical to the live release before and after). Another agent released minutes later (`platform 8995772a`, then merges `fb98333`), which contained my commits (verified in the running container: `jwt-auth.guard.js` carries `MIXED_ROLES`). |
| Passport (roles, grant API and screen) | first `kx-test/passport:571bce2` (my cherry-pick on top of the unpushed local `d04a450` that was live then). The next agent release `f4e8693` was built WITHOUT my commit even though the tag's source contains it (the running image had no `kiorly-roles.ts`, the grant route answered 404): rebuilt from a clean worktree at `f4e8693` as `kx-test/passport:f4e8693b` and released with `deploy.sh test --tag passport=f4e8693b`; one deploy was refused by the host lock (`another deploy is running`, exit 75) and the current release was re-applied with the SSM document (`mode=apply`) once the other deploy had finished. A later agent release `5386b65c` was verified to carry the roles. |
| Ops console (both admin hosts) | built from clean worktrees with the regenerated `ops.build.env` (unchanged), checked with `check-release-bundle.sh`, synced to `kx-test-site-kiorex-admin-990597228737` and `kx-test-site-kiorly-admin-990597228737` (assets immutable, `index.html` no-cache), CloudFront `E3QZ8P1W9X4CC` and `EQGFK1VR1MHT5` invalidated after each sync (four syncs; the last one from kiorex-platform `fb610a5` includes the bare-address fix found by the live spec). Before each static release the live bundle was compared with the previous build so another agent's static was not replaced by an older tree (the one live at 05:41 was built from a tree that included the plans and leads work; mine was built from `fb98333` plus my fix, later from `origin/main`). |

**Live accounts (throwaway, tagged `data_class=TEST`, names "[TEST] KX E2E ...")**: `+201000009701` growth_admin, `+201000009702` and `+201000009703` start as plain accounts and are granted `kiorly_ops` and `kiorly_admin` by the spec through the super admin API (audited, reason "kx-test e2e"). Remove with `e2e/kx-test/scripts/provision-role-accounts.sh --remove`. The grant is done only when the account does not hold the role yet (a grant ends the person's sessions).

**Live proof** `e2e/kx-test/tests/17-role-dashboards.spec.ts` (10 tests): all 10 passed on the deployed hosts, but in THREE runs, not one (the Passport address limit stopped each run at the next cold sign-in): tests 1 to 7 in one run (Passport grant and refusals, live API 200/403 samples for both Kiorly roles incl. CSV export, kiorly_ops and kiorly_admin dashboards in EN and AR light and dark, Kiorex console refusal, ops_admin dashboard), test 8 (finance) in a second run, tests 9 and 10 (growth_admin, super_admin) in a third. A single end-to-end run needs about six phone codes when no saved session is fresh. Not covered live: a PURE finance token (the seeded finance demo account also holds ops_admin, so its menu is the union and the spec asserts the switch instead) and a mixed Kiorly+Kiorex token (the grant refuses to create one; the guard refusal is covered by the generated platform test). Findings the live run produced and fixed: (1) the Kiorex console showed the no-access page at `/` before the index redirect (fixed in `fb610a5`, covered by a unit test); (2) the deploy race above (Passport image without my commit); (3) the Passport per-address code limit (20 per hour for one workstation shared by several agents) blocked the spec twice: the spec reuses saved sessions and spends at most one code per persona.

### Passport sign-in redesign: Create account, duplicate handling, Go back (28 Nov 2026)
No secret values here. No tofu applied, no Secrets Manager or DNS change, no migration (the pages use the existing generic `interaction_state` table; the Passport schema is unchanged).

| What | Artefact |
|---|---|
| Passport image (arm64, ECR `kx-test/passport`), each built from a clean `git worktree` of kiorex-account | `5b413838` (redesign), `6b4a608c` (Go back for kiorex-web answers `access_denied`, per `_docs/integrations/PASSPORT_ENTRY_CONTRACT.md`), `5386b65c` (consent tick kept after a failed code request). Only my changes were added on top of what the Passport release `f4e8693b` already carried (MFA coverage endpoint, Kiorly roles, fonts fix). |
| Release | `deploy.sh test --tag passport=<tag>` from a `git archive HEAD` of the workspace (real path under `/private/tmp`, url env files checked non-empty, 83 bytes). The live compose, Caddyfile and override were compared byte for byte with git before each release (identical); the other tags (`PLATFORM_TAG=fb98333`, `PHARMACY_API_TAG=c3496f9`, `LAB_API_TAG=a650127`) were taken from the live `release.env` and left alone. Releases `20261128T014557Z-51f1a111`, `20261128T015146Z-32bfbbef`, `20261128T015646Z-5284327f`. Passport `/healthz` 200 within one poll each time. |
| Backup before | `/srv/kx/backups/passport-pre-signin-redesign-20261128T014540Z.dump` (186 KB, `pg_restore -l` read back: 152 entries). Not needed (no migration), kept per rule. |
| Rollback | `deploy.sh test --rollback` promotes `releases/previous` (the Passport image before this work is `f4e8693b`). |

Verification (live): `GET https://passport.test.kiorex.com/healthz` 200; the authorize page of `kiorex-web` with `intent=register` opens on the Create account tab, no "Development identity provider" line (hosted), 39 KB of HTML. Live spec `e2e/kx-test/tests/19-passport-register.spec.ts` (7 tests, all passed on the second run): tabs and `intent` from the Kiorex Join us entry, consent gate, Arabic page (direction, labels, IBM Plex Sans Arabic computed font, Arabic-Indic digits typed become 0-9), Go back from the first step (hostile `return_to` values never followed, valid one honoured), a NEW throwaway patient created through Passport (name, consent, code), the new user signs in again, registering the same number says "You already have an account" only after the code, Go back and the browser Back step one screen at a time with no number in the address. Codes used: 4 for one synthetic number per run (plus 1 from a first run whose last assertion was wrong about Kiorex's welcome page, fixed). The throwaway accounts are tagged `data_class='DEMO'` in the Passport database (removable with `demo-data:remove`, which removes ALL tagged demo data, so it was not run).
Not done on purpose: no real number, no Clinic call, no change to sign-in limits, MFA policy, roles or `idp.json`.
Regression after the release (live, same Passport image `5386b65c`, run in separate hours because of the 20 codes per address and hour that other agents share): `01-edge-security`, `04-lab`, `04-pharmacy` 52 passed (saved Passport sessions were dead, so the Lab technologist and the Pharmacy cashier signed in through the new pages with one code each); `13-kiorly-home` and `14-dual-login` 20 passed (three codes in `14`). Spec 19: 7 passed. The Passport suite in the local throwaway stack: 35 passed (25 existing, 10 new).

### CDO pass: static releases (28 Nov 2026)
No secret values here. No tofu, no container, no database, no Secrets Manager change. Built from clean worktrees (platform `ed296ff`, account `75e56e8`) with regenerated registry env files, `check-release-bundle.sh` clean. Synced to `kx-test-site-kiorly-marketing-990597228737` (site HTML max-age 300), `kx-test-site-kiorex-marketplace-990597228737`, `kx-test-site-kiorex-admin-990597228737`, `kx-test-site-kiorly-admin-990597228737` (assets immutable, HTML no-cache). CloudFront invalidated `E15BCBE1TTZP1L`, `E2LL663XIANQEF`, `E3QZ8P1W9X4CC`, `EQGFK1VR1MHT5` (`I9ZHRK2R1598IHLHZGL2DOF2PM`, `I2E9P66AR0EIFPBGTBV6C6IHPH`, `I7XLIOYJJAE9DQMR4H96LEMZIS`, `I84FD4047PP9M3K0GUHTX8IJ8B`). Adds: Kiorly site CSP-safe accents (no inline style), plan CTA baseline; compact consent banner; humanised codes in ops tables. Live probe: zero CSP errors on test.kiorly.com. Review: `_docs/design/UI_UX_REVIEW.md`.

### CDO second pass: Passport account redesign and static releases (28 Nov 2026)
No secret values here. No tofu, no Secrets Manager change, no database change. Passport: image `kx-test/passport:65305c1c` (arm64, kiorex-account `65305c1`, built in a clean worktree), released with `deploy.sh test --tag passport=65305c1c` from a clean workspace worktree (SSM applied; other tags unchanged: platform `fb98333`, pharmacy-api `c3496f9`, lab-api `a650127`); rollback = `deploy.sh test --rollback` (previous Passport tag `5386b65c`). Adds the redesigned `/account/*` site, branded root redirect and 404, "Kiorly Admin" page title. Static (clean worktrees, regenerated registry env, `check-release-bundle.sh` clean): patient web, ops (both admin buckets, three syncs, final after `fix(a11y): scrollable plan tables are keyboard focusable`), Pharmacy and Lab web (`VITE_KIORLY_HOME_URL=https://app.test.kiorly.com`), Kiorly site; CloudFront invalidated on E2LL663XIANQEF, E3QZ8P1W9X4CC, EQGFK1VR1MHT5, E3G9V72X5CEJC2, E2L76Q76R1IOYS, E15BCBE1TTZP1L. Clinic web (sign-in MFA field) to `kiorex` and `main` (run 46103577009, web-only, success).

### Full end-to-end pass: live changes (28 Nov 2026)
No secret values here. No migration, no Secrets Manager change, no DNS change. Full matrix and results: `_docs/E2E_FULL_PASS_2026-11-28.md`.

| What | Artefact |
|---|---|
| Patient web (founder decision: Account page shows Sign out once) | kiorex-platform `0df73d3`, built from a clean worktree with the registry-generated `web.build.env`, `check-release-bundle.sh` clean, synced to `kx-test-site-kiorex-marketplace-990597228737` (assets immutable, `index.html` no-cache), CloudFront `E2LL663XIANQEF` invalidated (`I9BNHHPE0AXHOHIR9ZGSCR4AJX`). Live proof: `25-patient-web-walk` Sign-out test. |
| Pharmacy web and Lab web (sign-in header no longer overflows at 320 px) | kiorly-pharmacy `1666c48`, kiorly-lab `ee30402`, built from clean worktrees with `VITE_KIORLY_HOME_URL=https://app.test.kiorly.com`, synced to `kx-test-site-kiorly-pharmacies-990597228737` and `kx-test-site-kiorly-labs-990597228737`, CloudFront `E3G9V72X5CEJC2` (`IA5INWJ47QKBATL2KQFO49XBPV`) and `E2L76Q76R1IOYS` (`IBFX93UQJJRT2UQ9MPI6FDTD36`) invalidated. |
| Clinic host security headers | `tofu apply -target=module.clinic_link` in `infra/tofu/envs/test` (plan: 0 add, 1 change, 0 destroy): the response headers policy of `clinics.test.kiorly.com` now carries HSTS, nosniff, X-Frame-Options SAMEORIGIN and Referrer-Policy with `override=false` (headers the Clinic API sets itself win), X-Robots-Tag unchanged. The legacy distribution `d92iz83i79c05.cloudfront.net` and the App Runner service were not touched. Rollback: revert `modules/clinic_link/main.tf` and apply with the same target. |
| Temporary lead-form limits (release `20261128T053314Z-64e34e22`), restored afterwards | `deploy.sh test` from a clean `git archive` of the workspace with the override `LEADS_RATE_IP_PER_10MIN=80` and `LEADS_RATE_IP_PER_DAY=500` for the platform API only (compose, Caddyfile and OTP guard byte-identical to the live release, checked with `cmp`; tags unchanged: platform `fb98333`, pharmacy-api `c3496f9`, lab-api `a650127`, passport `65305c1c`). The 35 lead tests (`10`, `10b`, `10c`) ran, then a second release from the committed override removed both variables (container shows no `LEADS_RATE_*`; `/api/v1/public/leads/config` 200). Phone (3 per day), invalid input and global limits were never changed. |
| Passport data tagging | 16 throwaway Passport accounts that earlier runs of `14-dual-login` had created as `REAL` (owners of the throwaway Pharmacy and Lab organisations, found through the phones of their `@dual.kiorly.test` and `@dual-lab.kiorly.test` staff rows) were set to `data_class='DEMO'` so `demo-data:remove` finds them; spec 14 now tags its own accounts at the end. |
| Clinic `main` | web-only deploy of two test-only commits (`a2025ae1`, `39fb51c6` on `main`), Deploy to AWS run 46115141463 green; no API, no migration. |

#### Report-only CSP on every static site (28 Nov 2026, finding F-CSP-1)
`tofu apply -target=module.stack.module.static_site_aws` twice (each: 0 add, 1 change, 0 destroy; only the shared CloudFront response headers policy of the static sites). Every static site (patient web, ops and Kiorly admin, Kiorly Home, Pharmacy web, Lab web, Kiorly site) now sends `Content-Security-Policy-Report-Only` (`modules/stack/main.tf`, variable `csp_report_only` of `modules/static_site/aws`): default, script and connect sources are the site itself plus the hosts of this environment, one script hash per app for its small inline theme/language script, inline styles allowed, `frame-ancestors 'none'`, `object-src 'none'`. Observation only, nothing is blocked. Live spec `26-csp-observation` fails on any `[Report Only]` console message (signed out: zero violations on twelve pages). Turning it into an enforced `Content-Security-Policy` is a one-line change once the signed-in pages also show zero (and the hash list is part of each release check). Rollback: set `csp_report_only` to an empty string and apply with the same target.

### 28 Nov 2026, afternoon: Pharmacy and Lab price connection switched on (founder: "fix this from the best recommended architecture")

No secret values here. Decision: keep the shipped design of ONE platform-level key pair per environment (the platform signs, Pharmacy and Lab verify; all three containers run on the same host, so a separate pair per product would not reduce exposure and would add a code change), but never share it across environments (pilot and prod get their own pair; rotate by writing a new pair into the three bags and releasing). Key id `kx-test-plans-admin-1`, secret 40 random characters (openssl), generated at write time and shown nowhere. Done: added `KIORLY_PLANS_ADMIN_CLIENT_KEY/SECRET` to `/kx/test/platform` and `KIOREX_PLANS_ADMIN_CLIENT_KEY/SECRET` to `/kx/test/pharmacy` and `/kx/test/lab`, merging into each bag (keys before/after: platform 50 to 52, pharmacy 17 to 19, lab 17 to 19, every other key kept; the previous bags are saved in the git-ignored `_private/*-bag-backup-20261128-plans.json`). Then one release from a clean `git archive` of the workspace with the live tags unchanged (platform `fb98333`, pharmacy-api `c3496f9`, lab-api `a650127`, passport `65305c1c`), SSM applied. Checked: both product routes now exist and refuse an unsigned call (Pharmacy `GET /marketplace/v1/plans` 401, Lab `GET /api/v1/integration/v1/plans` 401, both were 404 before); each env file holds the pair. NOT yet run: the signed round trip through the Plans screen (`KX_E2E_REQUIRE_PRODUCT_PRICES=1 npx playwright test -c e2e/kx-test 16-plan-prices`, needs Passport sign-in codes).

### Growth and Marketing: static releases and Clinic web/API (28 Nov 2026)
No secret values here. No tofu, no container, no Secrets Manager change, no migration. Pharmacy web (kiorly-pharmacy `e3507b4`) and Lab web (kiorly-lab `c96b60a`) built from clean worktrees with `VITE_KIORLY_HOME_URL=https://app.test.kiorly.com`, synced to `kx-test-site-kiorly-pharmacies-990597228737` and `kx-test-site-kiorly-labs-990597228737` (assets immutable, `index.html` no-cache), CloudFront `E3G9V72X5CEJC2` (`I113J9KI4DNE90F89AIL0RKE7Y`) and `E2L76Q76R1IOYS` (`ICV24AXDRS7E7I0DJZ7FY67H18`) invalidated for `/` and `/index.html`. Pharmacy and Lab APIs unchanged (tags as before: platform `fb98333`, pharmacy-api `c3496f9`, lab-api `a650127`, passport `65305c1c`). Clinic: `main` `da6c4cf7` (same change as `kiorex` `e4b8948f`; API + web, no migration), via the normal Deploy to AWS run.

### Join requests: ONBOARDING draft, enrolment code on approval, reviewer-only cancel, owner rotation, reminders (28 Nov 2026)
No secret values here. No tofu applied, no Secrets Manager change, no lead-rate-limit override. Live release read first: platform `fb98333`, pharmacy-api `c3496f9`, lab-api `a650127`, passport `65305c1c` (kept); compose, Caddyfile and override byte-identical to the live release (sha256 compared).

| What | Artefact |
|---|---|
| Backup first | `/srv/kx/backups/platform-pre-leadrouting-20261128T143933Z.dump` (`pg_dump -Fc platform`, 777 KB, `pg_restore -l` 1102 entries); 67 migrations before |
| Platform API + jobs | image `kx-test/platform:7965a31` (kiorex-platform `7965a31`, clean worktree, arm64, `VITE_OIDC_AUTHORITY=https://passport.test.kiorex.com`). Additive migration `20270316090000_lead_routing_reminders_enrolment` (5 nullable `Lead` columns, 3 nullable `LeadOnboardingRequest` columns, table `LeadRoutingState`) applied on boot by the API container (68 migrations; `/health/ready` 200). The reminder timer runs in `kx-test-platform-jobs` (`JOBS_ENABLED=true`). |
| Release | `deploy.sh test --tag platform=7965a31` from a clean `git archive` of workspace `367ba38`, release `20261128T144006Z-3f8c53d6` (`DEPLOY_BUCKET=kx-test-deploy-990597228737`, `SSM_DOCUMENT=kx-test-deploy`). Only `PLATFORM_TAG` changed. |
| Ops console (both admin hosts) | `apps/ops` of `7965a31` with the regenerated `ops.build.env`, synced to `kx-test-site-kiorex-admin-990597228737` and `kx-test-site-kiorly-admin-990597228737` (assets immutable, `index.html` no-cache), CloudFront `E3QZ8P1W9X4CC` (`I98GAZ3NR22PZN3QUECK0M2VWC`) and `EQGFK1VR1MHT5` (`I11K0CY7I1080TTF3XD6Q7EN8J`) invalidated; the served bundle is `index-ngXrsRK_.js`. |

Live proof: unauthenticated `GET /admin/leads/routing` and `POST /admin/lead-onboarding/x/enrolment` answer 401 (routes exist), `GET /public/leads/config` 200. `e2e/kx-test/tests/10c-lead-onboarding-draft.spec.ts` rewritten for the new rules, 9 of 9 passed (draft at ONBOARDING reused by WON, approval created exactly one enrolment code shown once, a new one revoked the unused one, cancel needs a reason, enrolment revoked and test data removed at the end). Passport sign-ins: sessions reused (0 codes in the previous hour). NOT run live: `10`, `10b` (they need the temporary lead-limit raise), the round-robin and reminder behaviour on the live host (covered on private databases; the live team has one or two console users and a live rotation test would assign real accounts), any Arabic screenshot pass of `/leads/routing` on kx-test.

### Join requests: rotation on first request, secure enrolment code; Pharmacy and Lab home card (28 to 29 Nov 2026)
No secret values here. No tofu applied, no Secrets Manager change, no DNS change. Live release read first (S3 `releases/current`): platform `7965a31`, pharmacy-api `c3496f9`, lab-api `a650127`, passport `65305c1c`; compose, Caddyfile, OTP guard and override compared with `cmp` against the workspace files (identical).

| What | Artefact |
|---|---|
| Backup first | `/srv/kx/backups/platform-pre-secure-enrolment-20261128T200014Z.dump` (`pg_dump -Fc platform`, 799727 bytes, `pg_restore -l` 1105 entries); 68 migrations before, 69 after |
| Platform API + jobs | image `kx-test/platform:1bc14fa` (kiorex-platform `1bc14fa`, clean worktree, `--provenance=false`, arm64, `VITE_OIDC_AUTHORITY=https://passport.test.kiorex.com`). Additive migration `20270317090000_lead_enrolment_reveal` (one new table `LeadEnrolmentReveal`) applied on boot (`/health/ready` 200, both containers healthy). |
| Release | `deploy.sh test --tag platform=1bc14fa` from a clean `git archive` of the workspace (`infra/tofu`, `_docs/registry`), release `20261128T201426Z-f66d806d`, `DEPLOY_BUCKET=kx-test-deploy-990597228737`, `SSM_DOCUMENT=kx-test-deploy`. Only `PLATFORM_TAG` changed. Rollback: `deploy.sh test --rollback` (previous platform tag `7965a31`; the new table is additive and unused by the old image). |
| Ops console (both admin hosts) | `apps/ops` of `1bc14fa` with the registry-generated `ops.build.env` (`emit-env-from-registry.mjs --env test`), `check-release-bundle.sh` clean, synced to `kx-test-site-kiorex-admin-990597228737` and `kx-test-site-kiorly-admin-990597228737` (assets immutable, `index.html` no-cache; before: `index-ngXrsRK_.js`, after: `index-iIKj926P.js`), CloudFront `E3QZ8P1W9X4CC` (`I15VKZE0XN5G8KQVITWCMFE9B0`) and `EQGFK1VR1MHT5` (`I9I6NGSANB1X6PCS8AQR9IXQIY`) invalidated |
| Pharmacy web and Lab web (the Kiorex home card is not dismissible) | kiorly-pharmacy `7bc6d73` and kiorly-lab `4b2c011`, clean worktrees, `VITE_KIORLY_HOME_URL=https://app.test.kiorly.com`, `check-release-bundle.sh` clean, synced to `kx-test-site-kiorly-pharmacies-990597228737` (`index-B348Ugnm.js`) and `kx-test-site-kiorly-labs-990597228737` (`index-DZ82AAYP.js`); assets immutable, `index.html` no-cache, other files (favicon, logos) with no cache header; CloudFront `E3G9V72X5CEJC2` (`I5EWL8WFESVGEBHGSIYD2REGKK`) and `E2L76Q76R1IOYS` (`I55EI84Y39VM29FW8OTD29MN1Z`) invalidated |

Live proof (read only, no sign-in): `GET /api/v1/public/lead-enrolment` 200 with no-store, noindex, nonce CSP `default-src 'none'`; `POST .../status` with a bad token answers `{valid:false,reason:UNAVAILABLE}`; `POST /admin/lead-onboarding/x/send-secure` and `GET /admin/leads/routing` answer 401 (routes exist). NOT run live: the whole secure flow (it needs a signed-in super admin and a phone code; the Passport address limit applies to sign-ins, so no signed-in live spec was run) and the Clinic flag change (see handoff section 29, item 4).

#### Clinic flag `growth.provider_marketing_v2` (28 to 29 Nov 2026): NOT changed
No flag, password, plan, MFA policy or organisation data of the live Clinic was changed, and the Clinic account store was not read. Setting the flag needs a password sign-in of the platform super admin of the live Clinic, which an agent must not perform, so the step was handed back (instructions and facts in `_docs/LLM_HANDOFF.md` section 29, item 4). Before state: not read (OFF per `CLINIC_FIRST_DEPLOY_DRYRUN.md`). After state: unchanged.

### National reference catalogues: platform, Pharmacy, Lab, ops console, Pharmacy web, Lab web (29 Nov 2026, ADR-063)
No secret values here. No tofu applied, no Secrets Manager change, no DNS change, no Clinic change. Live release read first (S3 `releases/current`, `20261128T201426Z-f66d806d`): platform `1bc14fa`, pharmacy-api `c3496f9`, lab-api `a650127`, passport `65305c1c` (kept); compose, Caddyfile, OTP guard and override compared with `cmp` against the workspace files (identical). The other agent had finished (its last release 20:14Z, docs commit `8b59ca0`).

| What | Artefact |
|---|---|
| Backups first (`pg_dump -Fc`, `pg_restore -l` read back) | `/srv/kx/backups/platform-pre-refcat-20261128T202630Z.dump` (1112 entries), `pharmacy-pre-refcat-20261128T202630Z.dump` (578), `lab-pre-refcat-20261128T202630Z.dump` (714) |
| Images (arm64, ECR `kx-test/*`, clean `git archive`, `--provenance=false`) | platform `0bbc51c` (`VITE_OIDC_AUTHORITY=https://passport.test.kiorex.com`), pharmacy-api `b47efdd`, lab-api `b6fec46` |
| Migrations (all additive, applied on boot) | platform `20270320090000_reference_catalogues` (5 new tables, two seeded catalogue rows with NO items, triggers); Pharmacy `20270320090000_reference_list_mirror` (3 columns on `Drug` plus the enum, 3 new tables, `origin = LEGACY_SEED` for the shared seed rows); Lab `20270320090000_reference_tests_mirror` (nullable columns on `TestDefinition` and `Analyte`, 2 new tables, `CREATE EXTENSION IF NOT EXISTS pg_trgm`) |
| Registry | `KIOREX_REFERENCE_FEED_URL: "{url:kiorex.api}/api/v1/reference/v1"` on `kiorly.pharmacies` and `kiorly.labs` (workspace `337124d`); lands in the product env files by the normal release |
| Release | `deploy.sh test --tag platform=0bbc51c --tag pharmacy-api=b47efdd --tag lab-api=b6fec46` from a clean `git archive` of the workspace (`infra`, `_docs/registry`, commit `337124d`), release `20261128T203556Z-f3660374`, `DEPLOY_BUCKET=kx-test-deploy-990597228737`, `SSM_DOCUMENT=kx-test-deploy`; passport tag kept at `65305c1c`. Containers healthy about 50 seconds later; migration counts after: platform 70, Pharmacy 33, Lab 35. Rollback: `deploy.sh test --rollback` (the new tables and nullable columns are additive and unused by the old images). Two image builds were cancelled and redone before the release when a code change was needed (the shared credential); nothing from the cancelled builds was released. |
| Static | ops console of platform `0bbc51c` with the registry `ops.build.env` to BOTH admin buckets (`index-KscIAZgp.js`, before `index-iIKj926P.js`); Pharmacy web `b47efdd` (`index-BY7K6f70.js`, before `index-B348Ugnm.js`); Lab web `b6fec46` (`index-CPSC1RC_.js`, before `index-DZ82AAYP.js`); `check-release-bundle.sh` clean; assets immutable, `index.html` no-cache; CloudFront invalidated |

**Feed credential.** No new secret. The products hold NO control-plane product key on kx-test (and the platform has no product registration), so they pull with the platform credential pair they already share for plan prices (`KIOREX_PLANS_ADMIN_CLIENT_KEY/SECRET`); the platform accepts it on the feed (`ReferenceFeedGuard`). See ADR-063.

**Live proof (29 Nov 2026, no sign-in, read only).** Unsigned `GET /api/v1/reference/v1/catalogues`, `GET /api/v1/admin/reference-catalogues` and the Pharmacy and Lab `GET /api/v1/catalogue/reference/status` answer 401 (the routes exist). **The signed round trip works on the real hosts:** within a minute of the release both products pulled the (empty) catalogue and recorded `ReferenceCatalogueState` `lastStatus OK`, snapshot 0, 0 items (Pharmacy `DRUG_EG` 20:37:56Z, Lab `LAB_LOINC` 20:37:57Z), which needs the product to sign with the shared pair, the platform guard to accept it and the product to verify the page signature. Platform tables hold 2 catalogue rows (`DRUG_EG` snapshot 0 export off, `LAB_LOINC` snapshot 0 export on), 0 items, 0 imports. Pharmacy `Drug.origin`: 259 rows `LEGACY_SEED` (the shared synthetic seed), 0 adopted. Lab: 0 adopted tests. Served bundles: both admin hosts `index-KscIAZgp.js`, Pharmacy `index-BY7K6f70.js`, Lab `index-CPSC1RC_.js` (all 200).
**NOT run live:** any signed-in screen (the Reference catalogues console, the National list tab, the Reference tests tab), an import (the founder holds no EDA file and no LOINC download yet, and TEST data is refused on a live environment by design), an adoption, the live Playwright specs. The screens are proven on private stacks (see handoff section 30) and the feed on the real hosts as above.
**Mistake and fix during the static upload:** a wrong flag made the first asset sync fail while `index.html` was uploaded; the assets were uploaded seconds later and the CloudFront invalidations were created after both, so no visitor was served the new `index.html` without its assets.

### Addendum 29 Nov 2026: reference feed credentials are now dedicated (documentation only, nothing run)
Supersedes the "Feed credential. No new secret" paragraph above. Secret bag keys, per environment (`/kx/<env>/...`; values generated by `scripts/gen-reference-feed-credentials.mjs <env>` into the git-ignored `_private/`; a bag write replaces the whole JSON, so read the bag, add the keys, write it back; no tofu or aws command was run for this change):
| Bag | Key | Value |
|---|---|---|
| `/kx/<env>/platform` | `KIORLY_REFERENCE_FEED_CLIENTS` | JSON array text of `{"product":"kiorly-pharmacy"\|"kiorly-lab","keyId":"...","secret":"..."}`, at most two entries per product |
| `/kx/<env>/pharmacy` | `KIOREX_REFERENCE_FEED_CLIENT_KEY`, `KIOREX_REFERENCE_FEED_CLIENT_SECRET` | the Pharmacy entry's `keyId` and `secret` |
| `/kx/<env>/lab` | `KIOREX_REFERENCE_FEED_CLIENT_KEY`, `KIOREX_REFERENCE_FEED_CLIENT_SECRET` | the Lab entry's `keyId` and `secret` |
The plan-price pair (`KIORLY_PLANS_ADMIN_CLIENT_*`, `KIOREX_PLANS_ADMIN_CLIENT_*`) is no longer read by the feed. Until the keys exist the feed answers 401 and the products show the list as not connected; restart the three services after writing the bags (containers read the bag at start).


### eRx P0, dedicated reference feed credentials, catalogue reset/import, deploy-version banner (29 Nov 2026)
No secret values here. No tofu applied, no Secrets Manager change (bags already held `RX_VERIFY_HMAC_SECRET` 48 chars, `KIORLY_REFERENCE_FEED_CLIENTS`, and the Pharmacy and Lab `KIOREX_REFERENCE_FEED_CLIENT_KEY/SECRET`), no DNS change, no Clinic change, live Dr Ahmed Shall organisation untouched. An earlier run of this release was cut off by a connection error after reads and a docs commit only; the live state was re-read first (S3 `releases/current` `20261128T203556Z-f3660374`, hosts on `0bbc51c`/`b47efdd`/`b6fec46`, passport `65305c1c`, no new ECR tags, no new build-id) so nothing was half done. compose, Caddyfile, OTP guard and override compared with `cmp` against the workspace (identical).

| What | Artefact |
|---|---|
| Backups first (`pg_dump -Fc` in the postgres container, `pg_restore -l` read back in the container) | `/srv/kx/backups/platform-pre-erxp0-20261129T171931Z.dump` (914919 bytes, 1147 entries), `pharmacy-pre-erxp0-...` (449854 bytes, 600), `lab-pre-erxp0-...` (1672183 bytes, 731) |
| Images (arm64, ECR `kx-test/*`, clean `git archive`, `--provenance=false`) | platform `0f53b27` (`VITE_OIDC_AUTHORITY=https://passport.test.kiorex.com`), pharmacy-api `0e49bd7`, lab-api `22f3738` |
| Migrations (additive, applied on boot) | platform `20270325090000_rx_token_revocation` (71 total); Pharmacy `20270401090000_erx_p0_balance_and_prescriber` (35; includes the catalogue `20270325090000_*`); Lab `20270325090000_catalogue_reset_import` (36) |
| Platform env | `KX_ENV=test` (from `release.env`) and `NODE_ENV=production`, so the fail-closed Rx secret check applies and passed (API booted, `/health/ready` 200). `RX_ORDER_TOKEN_BIND_PHARMACY=true` is set in the registry (`_docs/registry/service-url-registry.yaml`, service `kiorex.api` env, workspace `2c62acb`), which ships in `urls/platform.env` with every release; it was included in this same release so no second release was needed. Confirmed inside the container: value `true`, `KX_ENV=test`, secret present. To switch off: set it to `false` in the registry and release. |
| Release | `deploy.sh test --tag platform=0f53b27 --tag pharmacy-api=0e49bd7 --tag lab-api=22f3738` from a clean `git archive` of workspace `2c62acb`, release `20261129T172401Z-ff34bea3`, `DEPLOY_BUCKET=kx-test-deploy-990597228737`, `SSM_DOCUMENT=kx-test-deploy`; passport tag kept `65305c1c`. Containers healthy about a minute later. Rollback: `deploy.sh test --rollback` (migrations additive). |
| Static (`VITE_BUILD_ID` = repo sha, `sync-static-site.sh`, `check-release-bundle.sh` clean) | patient web (platform `0f53b27`, bucket `kx-test-site-kiorex-marketplace-...`, `E2LL663XIANQEF`, invalidation `IBB3305PYNSVWOKQLXASK1T34J`); ops console to `kx-test-site-kiorex-admin-...` (`E3QZ8P1W9X4CC`, `INX1SJV7F6T4T3D68KTNC9RLP`) and `kx-test-site-kiorly-admin-...` (`EQGFK1VR1MHT5`, `I2VLRZJXQ8GO332OIY5RENQLW4`), built with the registry `web.build.env` / `ops.build.env`; Pharmacy web `0e49bd7` (`E3G9V72X5CEJC2`, `I77MFZNX14HUP0ELTDNJKIC701`); Lab web `22f3738` (`E2L76Q76R1IOYS`, `IC42MHSW81TOX1A94JUTY1S3S0`), both with `VITE_KIORLY_HOME_URL=https://app.test.kiorly.com`. Invalidations were `/*`. Pharmacy and Lab API images do not bake the web, so no build arg was needed. |

**Live proof (read only, no sign-in).** `/build-id.json` on the five hosts answers 200 `no-cache, no-store, must-revalidate` with the new id (`0f53b27` on test.kiorex.com, admin.test.kiorex.com and admin.test.kiorly.com; `0e49bd7` Pharmacy; `22f3738` Lab). `/api/v1/health/ready` 200 on api.test.kiorex.com, pharmacies and labs. Unsigned: Pharmacy `catalogue/reset/summary`, `POST catalogue/reset`, `catalogue/import/template`, `catalogue/reference/status`; Lab `catalogue/reset/summary`, `POST catalogue/reset`, `POST catalogue/bulk-import/runs`, `catalogue/reference/status`; platform `reference/v1/catalogues` and `admin/reference-catalogues` all 401; an unknown path 404 (so the 401s are real routes). Public `GET /rx/verify` without a token 200. **Reference feed with the dedicated credentials:** platform log `reference-feed pull product=kiorly-pharmacy keyId=rfph-test-... kind=DRUG_EG` and `product=kiorly-lab ... kind=LAB_LOINC` at 17:26:34Z, and `ReferenceCatalogueState` `lastStatus OK`, snapshot 0 in Pharmacy (17:26:35Z) and Lab (17:26:36Z).
**NOT verified:** any signed-in screen, a catalogue reset or import, an order-token round trip with pharmacy binding (needs a signed Rx and order), the deploy-version banner in a browser, passport health (the path I tried returned 404, passport was not changed).
**Notes and mistakes.** (1) The first backup readback showed 0 entries because the host has no `pg_restore`; it was redone inside the postgres container (counts above). (2) Building the ops console from a standalone `git archive` of kiorex-platform fails in `tsc -b` because `apps/ops/e2e/onboarding.spec.ts` imports `../../../../e2e/src/passport` from the workspace; the build succeeded after placing the workspace `e2e/` beside the archive. It is a latent repo defect for any CI that builds ops from the platform repo alone.


### Language in the URL: static deploy of patient web and Kiorly site (29 Nov 2026)
Founder-authorised static only. No secret values, no tofu, no containers, no Secrets Manager or DNS change, no Clinic change. Account 990597228737, eu-central-1.

| What | Artefact |
|---|---|
| Patient web test.kiorex.com | kiorex-platform `581788e` from a clean `git archive`, env from `emit-env-from-registry.mjs --env test` (`VITE_OIDC_AUTHORITY`, `VITE_SITE_URL`, `VITE_KIORLY_CLINICS_URL`, `VITE_KIORLY_SITE_URL`), `VITE_BUILD_ID=581788e`, `check-release-bundle.sh` clean. `scripts/sync-static-site.sh` to `kx-test-site-kiorex-marketplace-990597228737` (assets immutable, `index.html` and `build-id.json` no-cache, uploaded last). Entry `index-DMvDWsa-.js`, before `index-BPjLiMKt.js` (build `0f53b27`). CloudFront `E2LL663XIANQEF`, invalidation `IBMK2IKJCUWN000QOABQONVRKU` (Completed). |
| Kiorly site test.kiorly.com | kiorex-account `9b13ffd` from a clean `git archive`, `npm run build -w @kiorex/kiorly-site -- --env test` with `KX_REGISTRY_FILE` pointing at the workspace registry (origin https://test.kiorly.com, indexable false). Hashed assets synced immutable (not deleted), HTML `no-cache`, `robots.txt` default. Bucket `kx-test-site-kiorly-marketing-990597228737`, CloudFront `E15BCBE1TTZP1L`, invalidation `I8ACPUH0NPIO9MG170GRCSXG6W` (Completed). |
| Rollback | Both buckets were copied locally before the upload (git-ignored scratch). Revert = rebuild from the previous sha (platform `0f53b27`, account `331aff8`/previous head) and re-run the same upload, or re-upload the copy; old hashed assets were never deleted, so a re-upload of the old `index.html` is enough. Not needed. |

**Live proof (real Chromium, fresh context each time, both hosts).** Bare `/` with empty storage ends on `/ar` (Kiorex) and `/ar/` (Kiorly), `lang=ar dir=rtl`; English switch gives `/en` and `/en/`, `kx-lang` / `kiorly-lang` in localStorage and cookie, reload and a bare `/` in the same context and in a new tab land on `/en`; explicit `/ar` and `/en` always win and update the stored choice; `/en/doctors` loads 200 (no CloudFront 403/404), canonical follows; unprefixed legacy URLs redirect keeping query and hash (`/doctors?q=cardio&x=1#frag` to `/ar/doctors?...#frag`, `/?utm=a&b=2#plans` to `/ar/?...#plans`, with stored English to `/en/...`); no horizontal scroll at 390px in both languages; sign-in goes to `passport.test.kiorex.com` with `redirect_uri=https://test.kiorex.com/auth/callback`, `client_id=kiorex-web`, PKCE S256, `response_type=code`, in AR and EN. WhatsApp user agent: `og:title`, `og:description`, `og:url`, `og:locale`, absolute `og:image` (Kiorex `og-image.png` 200, 216 KB; Kiorly `og-image.jpg` 200, 63 KB) present for `/`, `/ar`, `/en`. Screenshots in `_private/language-url-live/` (git-ignored).
**Behaviours to know (by design, not defects).** (1) The Kiorex shell is a single static `index.html`, so a crawler without JavaScript sees the Arabic canonical, `og:locale=ar_AR` and `lang=ar` for `/en` too; canonical, hreflang, `og:url`, `og:locale` and `lang/dir` switch at runtime in a browser (verified: `/en` canonical `https://test.kiorex.com/en`, `og:locale=en_US`). (2) Kiorly `/` is the chooser/redirect page (English fallback text, canonical `/`, `x-default`); `/ar/` and `/en/` carry their own canonical, hreflang trio and og tags. (3) The Kiorly 404 page is bilingual with an English shell (`/nope` redirects to `/ar/nope`, which stays on the 404 page, no loop). (4) test.kiorly.com is non-indexable (`Disallow: /`), so no `sitemap.xml` is published there (404, unchanged); the sitemap with x-default is emitted only for indexable environments and was not seen live. (5) test.kiorex.com `/robots.txt` and `/sitemap.xml` answer 403 from the site bucket (not in the bucket, unchanged by this deploy; prod serves them from the API).


### Live AWS Clinic: eRx P0 deploy (29 Nov 2026)
Founder-authorised. Clinic repo main `3890f89a` to the live Clinic (CDK stack kiorly-clinics-management, App Runner kiorly-api-nagement, CloudFront d92iz83i79c05, also clinics.test.kiorly.com), account 990597228737, eu-central-1. No Kiorex, Pharmacy or Lab host touched, no sign-in, no secret read.

| What | Detail |
|---|---|
| Recovery point | RDS manual snapshot `clinic-pre-erx-p0-20261129` (encrypted, 20 GB, available 17:21 UTC), instance `kiorly-clinics-management-postgres9dc8bb04-cz4plxjhruab`. Kept, not deleted. Automated backups retention 35 days, deletion protection on. |
| Before | build id `da6c4cf7bd87995a3b5c27b70d584fde55d8f9fe` (built 2026-11-28 14:21Z) on both hosts; App Runner image tag `a5a7c9e1ed3b76216a13e9184d08c14c1c3c3efd385ce827f29a750f59949b3b`, last operation `a4cfea9fb71049ecb9a04e6142595128` (28 Nov). |
| Run | `deploy-aws.yml` workflow_dispatch on main, scope `full`, run https://github.com/mshall/clinics-management/actions/runs/46289560805 : CI test, deploy, seed and smoke all green. No new commit. |
| After | build id `3890f89a1e1a702ed2d8923fae0847adbf50bccf` (built 2026-11-29 17:38Z) on both hosts; App Runner image tag `8c1500e1f86da62ac54124e24a0dc541a560bd2b6bf7ca3c1d9063c45ba0ca25`, operation `2f171d385c714f9b9253a9ea964bef86` SUCCEEDED, service RUNNING. |
| Migrations | Boot log shows `20270308090000_erx_p0_snapshot_revocation_gate` and `20270309090000_erx_p0_medication_quantity_refills` applied (211 migrations); seed Lambda `migrate deploy` then `completed OK`. Both additive (new enums, one defaulted column Tenant.erxRequireVerifiedPrescriber DEFAULT 'OFF', new table, nullable columns, trigger). The only data change is one UPDATE revoking PrescriptionVerificationToken rows with revokedAt NULL whose encounter has an EncounterAmendment later than the token createdAt (revokeReason SUPERSEDED). |
| Checks (unsigned) | /health/live 200, /health/ready 200 `{"status":"ok","database":"ok"}`; SPA 200 with new entry `index-DjuTqWjL.js`; GET /api/v1/public/rx/verify/<unknown> 404 `RX_NOT_FOUND`, `cache-control: no-store`; 65 further unknown-token requests: 13 x 404 then 52 x 429; POST /api/v1/encounters/<id>/prescription/cancel unsigned 401. |
**NOT verified:** the count of tokens revoked and the Tenant.erxRequireVerifiedPrescriber value for Dr Ahmed Shall Group (database is private, no approved read path; OFF follows from the column default and no code or seed path sets it for existing tenants); any signed-in screen.
**Rollback.** Code: re-run deploy-aws.yml (workflow_dispatch, scope full) from the commit `da6c4cf7` (previous build) via a revert commit or a dispatch on that ref; the migrations are additive so the old code runs on the new schema. Data restore from the snapshot only if data is damaged (restore to a new instance, never over the live one). Revoked tokens would need the snapshot to identify them.

### Kiorly site redesign: static release (1 Dec 2026)
No secret values here. No tofu apply (only a read-only `tofu output`), no container, no database, no Secrets Manager change; the Clinic, its RDS and the VPC endpoints were not touched. kiorex-account `ff5c83e` (`apps/kiorly-site`, pushed to `main` with `[skip ci]`) built from a clean worktree with `--env test` and the workspace registry (`KX_REGISTRY_FILE`), origin `https://test.kiorly.com`, `indexable false` (noindex kept, robots `Disallow: /`). Synced to `kx-test-site-kiorly-marketing-990597228737` (from the `static_buckets` output): hashed CSS, JS and the four new WOFF2 fonts with `public,max-age=31536000,immutable` (old hashed assets kept, no `--delete`), `assets/brand` and `assets/share` with `max-age=86400`, HTML and `robots.txt` with `no-cache`. CloudFront `E15BCBE1TTZP1L` invalidation `IAP627RGUEDMO82MUJPO5YHH2T` for only `/index.html`, `/`, `/en/`, `/en/index.html`, `/ar/`, `/ar/index.html`, `/404.html`, `/assets/share/og-image.jpg`. Live check: `/en/` and `/ar/` serve the new page, noindex meta present, CSS and WOFF2 200, empty console (no CSP violations). Details: `_docs/KIORLY_SITE_REDESIGN_2026-12-01.md`. Rollback: rebuild kiorex-account `fffe2ea` with `--env test` and sync the same way.

---

## kx-test hardening release (27 Nov 2026, afternoon)

_Former file: `infra/tofu/docs/DEPLOY_LOG_kx-test_hardening.md`_

No secret values here. The AWS Clinic stack (E1DE0H2K3M17YL, its RDS and App Runner) and every Clinic-related tofu module were not touched; no tofu was applied (deploy script and images only).

Closes the known gaps the deployed e2e suite reported. Founder approved redeploying the affected services.

| # | Gap | Fix | Where |
|---|---|---|---|
| 1 | Pharmacy and Lab APIs sent no `X-Robots-Tag` | Caddy adds `X-Robots-Tag: noindex, nofollow` to every response when `KX_ENV` is not `prod` (`?` prefix: keeps the value the platform or Passport already set, so never duplicated). `KX_ENV` is passed to the caddy container by compose. | `infra/tofu/deploy/compose/Caddyfile`, `docker-compose.yml` |
| 2 | Passport reflected any `Origin` on `/me` | The oidc-provider library reflects the Origin on requests that fail before a client is known (no or invalid token) and only withdraws it once a client is refused. A post-processing middleware now strips every CORS header unless the Origin is one of the origins of the registered clients' redirect and post-logout URIs. | kiorex-account `provider.ts` (`corsAllowList`), test `cors-and-client-ip.test.ts` |
| 3 | Lab did not name a rejected signature like the Pharmacy | The Lab now answers 401 `{ statusCode, code: "HMAC_REJECTED", message: <reason> }` for unknown key, bad signature, stale timestamp and replayed nonce (was `INVALID_CLIENT`, `INVALID_SIGNATURE` + `reason`, `REPLAYED_NONCE`). The contract openapi description was updated (documentation only; no schema, path or field changed; the platform client only reads the status). | kiorly-lab `integration-auth.service.ts`, kiorex-contracts `openapi/kiorly-lab.v1.openapi.json` |
| 4 | Per-IP OTP limit keyed on the CloudFront edge address | Caddy hands the apps exactly the LAST `X-Forwarded-For` entry (the viewer address CloudFront appended; earlier entries are visitor-controlled and never used) as a single-value header. Passport `KX_TRUST_PROXY=true` reads the last entry and ignores a non-IP value; platform, Pharmacy and Lab get `TRUSTED_PROXY_HOPS=1` (Express `trust proxy`). Trust boundary: the host security group admits only the CDN prefix list and every request needs the shared `X-Origin-Secret`, so a request that passed the secret check came through our CDN. | `Caddyfile` (snippet `upstream`, comment), `docker-compose.yml`, kiorex-account `http.ts` |
| 5 | "Continue with Fake Hospital SSO (dev)" shown | `account.provider_sso` now defaults to OFF on a public deployment (explicit `KX_FLAG_ACCOUNT_PROVIDER_SSO=true` still works); local dev keeps it. Production refusal and the other public-mode rules are untouched. | kiorex-account `config.ts` |
| 6a | Statement screens dropped the cash vs cash-transfer split | `cashBreakdown` and `unknownTender` are kept by `normalizeStatement` and shown as their own rows (EN/AR) in the Pharmacy and Lab web card, the printable statement and the staff app card. | kiorly-pharmacy, kiorly-lab, kiorly |
| 6b | Mobile statement route answered 503 for an unconnected organisation | `GET /mobile/growth/commission-statement` answers 200 `{ connected: false, code: "STATEMENT_NOT_CONNECTED", period }`; real failures (`STATEMENT_UNAVAILABLE`) and role refusals still throw. The staff app shows the neutral not-connected line (an older API's 503 is still handled). The web workspace route keeps its 503 with the same code. | kiorly-pharmacy, kiorly-lab, kiorly |
| + | Finding while verifying: every Passport restart reverted the e2e provisioning and wrote the PUBLISHED dev TOTP secrets back into the hosted database | The demo seed reconciled the demo accounts on each start (roles, status, deterministic dev TOTP). On a public deployment it is now insert-if-missing only and writes no TOTP. After the first Passport restart of this release the ops_admin and finance TOTP secrets were the published ones and the owners had lost the `owner` role; `e2e/kx-test/scripts/provision-e2e-secrets.sh` (idempotent) was re-run and the values were compared with Secrets Manager (same). A restart no longer reverts them. | kiorex-account `accounts.ts` |

### Images and release
arm64 images pushed to ECR `kx-test/*`: passport `68dba813` (first `3a74e749`, superseded), pharmacy-api `5c458fd6`, lab-api `a38ec5e6`; platform image unchanged (`2958d42c`; its container is recreated only for the new `TRUSTED_PROXY_HOPS`). Releases applied with `infra/tofu/deploy/scripts/deploy.sh test --tag ...` (SSM): `20261127T115727Z-e567972e` and the Passport follow-up. Static: Pharmacy web and Lab web rebuilt with `VITE_KIORLY_HOME_URL=https://app.test.kiorly.com` (as before), synced to the two site buckets, CloudFront invalidated.

### Verification (live hostnames)
- `x-robots-tag: noindex, nofollow` (single value) on `api.test.kiorex.com`, `passport.test.kiorex.com`, `pharmacies.test.kiorly.com`, `labs.test.kiorly.com`, also on 401, 404 and partner paths.
- `GET https://passport.test.kiorex.com/me` with `Origin: https://evil.example.com`: no `access-control-allow-origin`; with `Origin: https://pharmacies.test.kiorly.com`: allowed.
- Partner route without credentials: `{"statusCode":401,"code":"HMAC_REJECTED","message":"unknown client key"}` on both products.
- `otp_send_log.ip` after the release shows the real visitor address (the workstation's), no longer a 3.172.97.x edge address.
- Passport sign-in page: no Fake Hospital button.
- Suite: `npx playwright test -c e2e/kx-test`: 91 passed, 1 skipped (`test.fixme`: booking needs a Clinic wired to kx-test). The three known-gap tests are now real assertions.

### Operator notes
- The per-IP OTP limit (20 per hour) now counts the real visitor; all runs from one workstation share one bucket (the suite used 19 of 20 in the busy hour of this release).
- Saved e2e sessions outlive a Passport reprovisioning: after changing roles or TOTP delete `e2e/kx-test/.auth/*.json` (a session saved before the owner role existed has no MFA claim).
- Not done on purpose: MFA role policy for real owners (founder decision pending), the `market.eg.live` gate, the Clinic copy of the statement normaliser (separate repo and rules).

---

## kx-test release: MFA policy and no published demo TOTP secrets (27 Nov 2026, evening)

_Former file: `infra/tofu/docs/DEPLOY_LOG_kx-test_mfa.md`_

No secret values here. The AWS Clinic stack (E1DE0H2K3M17YL, its RDS and App Runner) and every Clinic-related tofu module were not touched; no tofu was applied. Redeploying Passport, Pharmacy and Lab was approved by the founder.

### What was released

| Service | Change | Artefact |
|---|---|---|
| Passport | MFA policy (tables `mfa_policy`, `mfa_policy_changes` created by the idempotent migration at start-up; `/api/ops/mfa-policy*`; Ops, MFA policy page; sign-in offers the code to enrolled people and enforces it where the policy says); no TOTP is loaded from the seed on a hosted start | image `kx-test/passport:04ca9f7f` (kiorex-account `04ca9f7`), release applied with `infra/tofu/deploy/scripts/deploy.sh test --tag passport=04ca9f7f` |
| Pharmacy web | friendly screen for `403 MFA_REQUIRED` with the link to Passport Security (EN/AR) | static build of kiorly-pharmacy `118329d`, synced to `kx-test-site-kiorly-pharmacies-990597228737`, CloudFront `E3G9V72X5CEJC2` invalidated |
| Lab web | same | static build of kiorly-lab `b5006d6`, synced to `kx-test-site-kiorly-labs-990597228737`, CloudFront `E2L76Q76R1IOYS` invalidated |
| Pharmacy API, Lab API, platform | unchanged (`5c458fd6`, `a38ec5e6`, `2958d42c`) | |

### Incident during the release (fixed, no lasting effect)

The first `deploy.sh` run produced a release whose `urls/*.env` files were EMPTY, so Passport refused to start ("ISSUER must be the final public https URL") and was down for about three minutes. Cause: the script was run from `/tmp/...` on macOS, where `/tmp` is a symlink to `/private/tmp`; `_docs/registry/validate-registry.mjs` decides whether it is the entry point by comparing `path.resolve(argv[1])` with the real path of the module, so under a symlinked path it printed nothing and the host rendered Passport without `ISSUER`. The previous release was restored with `deploy.sh test --rollback` (healthz 200 again), then the release was redone from the real path `/private/tmp/...` with non-empty url files. Why it was exported at all: the working tree of the workspace held another agent's uncommitted edits to `deploy.sh` and `docker-compose.yml` (OTP guard), so the release was built from `git archive HEAD` instead. Follow-up for the deploy tooling (not changed here): make `validate-registry.mjs` compare real paths (`fs.realpathSync`) and let `deploy.sh` fail when a url env file is empty.

### Verification (live hostnames)

- `https://passport.test.kiorex.com/healthz` 200 after the release; the Passport account site serves the new page `/account/ops/mfa` for ops.
- Policy default on kx-test: OFF (`mfa_policy` empty, optional for everybody). The live spec switched it on for one organisation and back off; the final state was asserted by a read-only database query (policy disabled, the demo pharmacist has no authenticator row). The change history (maker `+201000009001`, checker `+201000009002`) stays in `mfa_policy_changes` and the hash-chained audit log.
- Old demo TOTP secrets: for each of the three ops accounts the phone code was real and the code computed from the OLD secret was refused by Passport ("Incorrect code", no session); `SELECT count(*) FROM totp_credentials WHERE secret IN (<old secrets>)` returned 0 (read only, over SSM).
- Pharmacy web: a PHARMACIST signed in with the phone code only reaches the friendly "set up two-step verification" screen with the link to `https://passport.test.kiorex.com/account/security`; with the policy on for the organisation the same person is walked through enrolment (no skip), signs in with the MFA claim and `/auth/me` answers 200. Lab web: same screen when the API answers 403 `MFA_REQUIRED` (injected at the browser, no privileged Lab demo persona without MFA exists).

### Suite (`npx playwright test -c e2e/kx-test`, 27 Nov 2026)

- Full run after the release: 113 passed, 1 failed, 2 skipped (both `test.fixme`: patient booking and the throwaway Clinic organisation), 5 did not run (they follow the failure in a serial group). The one failure was the new `08-mfa-policy` first test: its helper waited for the browser to leave the Passport host, but the Passport account site IS the Passport host (a bug in the new spec, not in the release).
- After fixing the spec (the helper now ends on `/account`; the ops personas use their saved session plus a real `/api/step-up` call instead of a new phone code): `08-mfa-policy` re-run alone, 6 passed.
- A second complete run was not possible in the same hour: Passport allows 20 one-time codes per client IP per hour and the first complete run plus the new specs used 20 (the limit was NOT reset). Re-run the whole suite after the window (the oldest code of this session expires at 14:19 UTC); expected 119 passed, 2 skipped.

---

## kx-test release: final whole-ecosystem sweep (27 Nov 2026, evening)

_Former file: `infra/tofu/docs/DEPLOY_LOG_kx-test_sweep.md`_

No secret values here. The AWS Clinic stack (E1DE0H2K3M17YL, its RDS and App Runner) was not touched by tofu; the Clinic was changed only through its normal `main` deploy (see the last section). No tofu was applied.

### What was compared (live image tag versus origin/main, 27 Nov 2026 evening)

| Service | Live before | origin/main | Action |
|---|---|---|---|
| platform-api and jobs | `0495e900` | `0495e900` | none |
| pharmacy-api | `c05e9cbb` (already carries ADR-060: `20270312090000_tenant_market_immutable` applied, trigger present) | `c05e9cbb` | none |
| lab-api | `fab6d47f` (migration `20270312090000` NOT applied) | `85ce4a97` (ADR-060 market immutability) | released, below |
| passport | `04ca9f7f` | code identical for the service; later commits only touch the Kiorly site and docs | see the Passport section |
| Pharmacy and Lab web (static) | MFA friendly screen already synced (release of the MFA log) | unchanged since | none |

### Lab release (ADR-060 market immutability)

1. Safety check of the migration: it only creates the function `kx_tenant_market_immutable()` and the trigger `Tenant_marketCode_immutable` (BEFORE UPDATE OF "marketCode" ON "Tenant"); no row is read or written; kx-test holds one Lab tenant (market `EG`), so the trigger cannot fire on existing data.
2. Backup first: `pg_dump -Fc lab` to `/srv/kx/backups/lab-pre-market-immutable-20261127T145841Z.dump` on the host (about 1.6 MB).
3. Image `kx-test/lab-api:85ce4a97` built from the merged head (`docker build -f apps/api/Dockerfile`), pushed, released with `deploy.sh test --tag lab-api=85ce4a97` (release `20261127T145933Z-397254ef`; only `LAB_API_TAG` changed, the other three tags were read from the live `release.env` first).
4. Verified: container healthy, `_prisma_migrations` newest row `20270312090000_tenant_market_immutable`, trigger `Tenant_marketCode_immutable` present, `https://labs.test.kiorly.com/health` 200.

### Deploy tooling hardening (committed in the workspace)

`infra/tofu/deploy/scripts/deploy.sh` now refuses (exit 65) a `KX_REGISTRY` that has neither a dot nor a slash (the incident of the closing release: a display name made `docker compose pull` fail on the host), refuses a stored registry value of that kind, refuses an empty `release.env` value, and refuses any empty `urls/<product>.env` (the incident of the MFA release: Passport started without its issuer). Offline test: `bash infra/tofu/deploy/scripts/test-deploy-guards.sh` (3 cases). `validate-registry.mjs` already compares real paths (the macOS `/tmp` symlink case).

### Passport release (sign-in limits)

1. Backup first: `pg_dump -Fc passport` to `/srv/kx/backups/passport-pre-signin-limits-20261127T152836Z.dump` on the host (113 KB). The schema change is additive (two new tables `signin_limits`, `signin_limits_changes`, created by the idempotent start-up migration); nothing existing is altered.
2. Image `kx-test/passport:437a988` (kiorex-account `437a988`), release `20261127T152921Z-ec90eb24` (only `PASSPORT_TAG` changed; the other tags were read from the live `release.env` first).
3. Verified: `https://passport.test.kiorex.com/healthz` 200, container healthy, `GET /api/ops/signin-limits` 401 without a token; the live spec `12-signin-limits` proves the defaults (5, 20, 5, 300, 15), the ranges and a full maker-checker round trip.

### Host housekeeping

The host disk was 90 percent full (25 of 29 GB, mostly old images). `docker image prune -a -f` freed 16 GB (now 9.7 GB used, 35 percent). Rollback still works: `docker compose pull` fetches a missing image from the registry.

### Clinic (both branches, deployed from `main`)

Founder rules followed: change on `kiorex` (`d03f1404`) and `main` (`c2bbf6e1`, no `[skip ci]`), no run in flight before the push, RDS snapshot `pre-seed-scrub-20261127` taken first (no migration in this change, the snapshot is a precaution because the post-deploy seed runs against the real organisation), run `46024320894` watched to green (CI test, deploy, post-deploy smoke). After the run: `https://d92iz83i79c05.cloudfront.net/api/v1/health/ready` `{"status":"ok","database":"ok"}`, `https://clinics.test.kiorly.com/api/v1/health/ready` 200, and the seed Lambda log says "existing database content detected - incremental ensure only (no deletes, no password/role overwrites)". The organisation's rows were not read or written by this release other than through that insert-only seed. A deeper per-organisation check needs a signed-in session and was deliberately not made with the published demo password.

---

## kx-test release: closing test run (27 Nov 2026, evening)

_Former file: `infra/tofu/docs/DEPLOY_LOG_kx-test_closing.md`_

No secret values here. The AWS Clinic stack (E1DE0H2K3M17YL, its RDS and App Runner) and every Clinic-related tofu module were not touched; no tofu was applied (deploy script and images only). Redeploying the services whose code changed was part of the founder's task.

### What changed and what was redeployed

| Service | Change | Image |
|---|---|---|
| platform | `@kiorex/contracts` 1.13.2 vendored; the flag catalogue gains `clinic.pay_collections` (launch-locked, same text as the contract; the Clinic already enforced the key and, being launch-locked, already evaluated it OFF without gate evidence, so no behaviour change) | `kx-test/platform:0495e900` (merged head of 27 Nov: includes the other agents' leads, market launch and OpenAPI commits) |
| pharmacy-api | contracts 1.13.2; table `DemoMarker` (migration `20270311090000_demo_marker`, applied by the entrypoint's `prisma migrate deploy`); the demo seeds tag their rows; `demo-data:remove` in the runtime image | `kx-test/pharmacy-api:f90df3db`, then `c05e9cbb` (`demo-data:remove` moved to `src/seed`, so the runtime image carries it: `docker exec kx-test-pharmacy-api-1 node dist/seed/demo-data-remove.js --dry-run` prints "no marked demo organisation") |
| lab-api | same as the Pharmacy; `docker exec kx-test-lab-api-1 node dist/seed/demo-data-remove.js --dry-run` prints "no marked demo organisation" (kx-test has no demo laboratories) | `kx-test/lab-api:fab6d47f` |
| compose bundle | new one-shot service `otp-guard` (`deploy/compose/kx-guard-otp.sh`): Passport depends on it; on `test` it only prints a notice (mock codes in the Passport log are how the live suite signs in), in `pilot` and `prod` it refuses a Passport in mock messaging mode or with the dev bypass or dev inbox on | no image (runs inside the caddy image already on the host) |
| passport | code unchanged, container NOT recreated (`04ca9f7f`) | none |

Releases (all by `infra/tofu/deploy/scripts/deploy.sh test --tag ...` through SSM): `20261127T142124Z-682d4e60` (pharmacy, lab, otp-guard; platform tag held at the other agent's `d347faa8`), `20261127T142450Z-51c95cf0` (platform `0495e900`), `20261127T143314Z-794d1fdb` (pharmacy-api `c05e9cbb`).

### Incidents while releasing (both recovered, no outage beyond a pull failure before any container was touched)

1. A first release was uploaded with `KX_REGISTRY=kx-test` (the display value I had read from a `sed`-shortened listing); the host's `docker compose pull` failed ("pull access denied for kx-test/lab-api") BEFORE `up`, so every container kept running; the same command with the full registry URL (`<account>.dkr.ecr.eu-central-1.amazonaws.com/kx-test`) was applied one minute later. `deploy.sh` should refuse a `KX_REGISTRY` without a dot or a slash (follow-up, not changed here).
2. Another agent deployed platform `d347faa8` (built from the `origin/main` line that did not contain my commits) 30 seconds before my first platform release; a release built from my own line would have regressed their market-launch change. The release was redone from the merged head (`0495e900`) after reading `/opt/kx/releases/current/release.env` over SSM. Lesson in the handoff: read the live `release.env` first and build from the merged head.

### Verification

- Hosts after the releases: platform, Passport, Pharmacy, Lab health 200; containers healthy; `otp-guard` exited 0 with the notice.
- Live suite `npx playwright test -c e2e/kx-test` (saved sessions reused): **119 passed, 2 skipped (the two `test.fixme` that need a human market gate and a throwaway Clinic organisation), 4 failed, 11 did not run** (the serial specs behind the failures). The four failures are not in the scope of this release and none touches what changed: `08-mfa-policy` (after `Add a rule` the form shows two rule groups and `getByLabel('Applies to')` matches both: a strict-mode locator in the spec; the test stops before it submits anything), `10-site-leads` (a text locator matches both the e-mail and the company cell), and two in `11-kiorly-markets` (`GET /marketplace/v1/markets` answers 404 on the live Clinic: the Clinic side of ADR-060 is not deployed; the Clinic is outside this task). Specs 01 to 07 and 09 are all green.

- After the last release the specs of this release's scope were run again: `01-edge`, `04-pharmacy`, `04-lab`, `05-partner`, `06-privileged-mfa`: 71 of 71 pass.

---

## kx-test: live Clinic access hardening, cheaper egress, Lab release, test organisation (27 to 28 Nov 2026)

_Former file: `infra/tofu/docs/DEPLOY_LOG_kx-test_clinic_access.md`_

No secret values in this file. Real organisation Dr Ahmed Shall Group was touched only by the approved password rotation (its own change-password route, one row update per account, nothing else read or written beyond the user list needed to find seeded accounts).

### A. Published demo password removed from the live Clinic

Finding and recommended order: `_private/SEED_PASSWORD_FINDING_2026-11-27.md` (git-ignored). Done in the safe order:

1. GitHub Actions secrets `SMOKE_LOGIN_EMAIL` and `SMOKE_LOGIN_PASSWORD` on `mshall/clinics-management` (first the old value so the first pipeline run could still sign in, then the rotated one). `scripts/cicd-post-deploy-smoke.sh` and `scripts/integration-api-smoke.sh` now fail with a clear message when the two are unset (the second keeps the local-dev fallback ONLY for a localhost API). Both deploy workflows pass the secrets. RDS snapshots `pre-password-rotation-20261127` and `pre-clinic-access-20261127` taken first.
2. Seed made safe (kiorex `8a1760e7`, main merge `60cc4fb2`, Deploy to AWS run `46030940967` green): `PRISMA_SEED_ENSURE_DEMO_PASSWORDS=false` on the seed Lambda (CDK stack and handler default). The seed code now honours an explicit `false` even when `NODE_ENV` is unset (the old condition fired in the Lambda regardless of the flag), never re-sets an existing password, and creates a missing seeded account with a random unknown password. The smoke of that run signed in with the still-old password (secret temporarily the old value), by design.
3. Rotation through the Clinic's own `PATCH /auth/me/password` after logging in with the old password, one account at a time (script run from the operator machine, new passwords generated with a CSPRNG and written to the git-ignored private file BEFORE each change, never printed): 31 accounts rotated: the real organisation's `admin@` and `dr.ahmed@` and one more seeded org account, the platform super admin `superadmin@kiorly.com`, the sales rep, the 10 named and 13 bulk accounts of the demo group "Kiorly Clinic Group (Demo)" and the three `kxdev` doctors. The other seeded names of the real organisation (supervisor, per-clinic staff) do not exist or already had a different password, and the organisation's 12 users were listed once to find any other account still on the old value (one was). Sessions of rotated users are revoked by the endpoint. Values: AWS Secrets Manager `/kx/test/clinic-live-accounts` (new) and the private register section "Live Clinic AWS accounts". GitHub secret `SMOKE_LOGIN_PASSWORD` updated to the new admin value.
4. Second push (kiorex `ad1c0ba8` and `daa91bdd`, main merge `80af55f0`): the published dev marketplace client `kx_dev_client` (its secret was committed in the seed and ensured active with scopes MARKETPLACE and ONBOARDING_IMPORT on every deploy) is now deactivated on deployed environments and never created; seed logs and guides no longer print a password for the live accounts; the local Playwright specs refuse a non-localhost `PLAYWRIGHT_BASE_URL`; local-dev seeds stay documented as local only.
5. Verification: see the end of section C (run id, sign-in on both hosts with the new password, the old one refused).

### B. Cheaper Clinic egress (NAT instance)

Before: managed NAT gateway `nat-02829358e83dd5986` plus its Elastic IP, about 38 + 3.65 USD per month plus 0.052 USD per GB. After: one `t4g.nano` NAT instance `i-09d3f1ce96920f95d` (plain Amazon Linux 2023, nftables masquerade, source/destination check off, IMDSv2 only, encrypted 8 GB gp3, SSM access, Elastic IP `3.70.36.128`), two CloudWatch alarms (system check fails: EC2 recover; instance check fails 3 minutes: reboot). About 8.6 USD per month all in (instance 3.9, Elastic IP 3.65, volume 0.8, alarms 0.2), saving about 33 USD per month. Code: `modules/clinic_link` (variables `egress_gateway_enabled`, `egress_instance_enabled`, `egress_route_via`), values in `envs/test/terraform.tfvars`.

Steps and checks:
1. `tofu plan -target=module.clinic_link`: 8 to add, then apply (nothing of the Clinic, RDS or App Runner in any plan; an unrelated tag drift on the host data volume was left alone by targeting).
2. First boot failed: `dnf` was OOM-killed on 0.5 GB (the repository metadata is large). Fixed by a 1 GB swap file in the user data (the script in `main.tf` is the corrected one and was run once over SSM on the live instance); the reboot test proved forwarding, the masquerade rule and the swap survive a reboot.
3. Proof before the switch: a temporary probe instance in the Clinic's public subnet (no public address) reported the managed gateway's address `52.57.103.77` and 200 from Passport, the platform and the legacy CloudFront host. A first probe with the VPC default security group looked broken only because that group has no outbound rule (CDK default).
4. Cutover: `egress_route_via = instance` (two in-place route changes, about 2 seconds). The same probe then reported `3.70.36.128` and the same three 200s. `npx playwright test -c e2e/kx-test 07-clinic-wiring` 18 passed (browser Clinic to Passport chain with the server-side token exchange from App Runner, signed provider and slot sync).
5. Removal: `egress_gateway_enabled = false` destroyed the gateway and its Elastic IP (the address release needed one retry while AWS detached the gateway's interface). Probe instance and its temporary security group deleted.
Trade-offs: a single instance (no managed multi-AZ; recovery by alarm takes a few minutes during which the Clinic API cannot call Passport or the platform, sign-in with passwords and the staff app keep working), lower sustained bandwidth (baseline roughly 32 Mbps, bursts to 5 Gbps, far above the Clinic's calls), the outbound address changed once (nothing allow-lists it), the user data is not re-applied by tofu (`ignore_changes`).
Rollback to the managed gateway (about 2 minutes): in `envs/test/terraform.tfvars` set `clinic_egress_gateway_enabled = true` and `clinic_egress_route_via = "gateway"`, `tofu apply -target=module.clinic_link` (creates gateway and Elastic IP, then points the two routes at it), verify, then `clinic_egress_instance_enabled = false` and apply again.

### D. Lab `5548b72` (GET /worklist accepts specimenId) on kx-test

Live `release.env` read first (platform `0495e900`, pharmacy-api `c05e9cbb`, lab-api `85ce4a97`, passport `437a988`); Lab database dumped `pg_dump -Fc lab` to `/srv/kx/backups/lab-pre-worklist-20261127T160943Z.dump` (1.6 MB, `pg_restore -l` 705 entries); image `kx-test/lab-api:5548b72` built from a clean worktree (arm64) and pushed; `infra/tofu/deploy/scripts/deploy.sh test --tag lab-api=5548b72` changed only `LAB_API_TAG` (other tags kept as read). Verified: container `Up (healthy)`, `https://labs.test.kiorly.com/healthz` and `/api/v1/health/ready` 200, `GET /api/v1/worklist?specimenId=x` without a token 401 (route present and guarded). No schema change in the commit.

### C. Throwaway test organisation for the booking tests

Route chosen (least risky): neither the public signup (needs a real WhatsApp one-time code) nor the platform-admin screens (a dozen manual steps with doctor verification documents), but a purpose-built, tagged, idempotent seed module that only runs on an explicit seed Lambda invocation payload, never on a deploy: `apps/api/prisma/kx-e2e-org.seed.ts` and `kx-e2e-org.cli.ts` (kiorex `ad1c0ba8`, main merge `80af55f0`), the same row shapes as the existing Kiorex dev seed. Created by `aws lambda invoke ... --payload '{"kxE2eOrg":"ensure","ownerPassword":"<from /kx/test/e2e>"}'` (payload built from a temporary 0600 file, deleted straight after; the handler never logs the payload). Result: tenant "[TEST] KX E2E Clinic (removable)" (market EG, PRO subscription ACTIVE), one clinic (licence `KXE2E-EG-CAI-01`), visit types Consultation 100 EGP and Follow-up 60 EGP (marketplace bookable), owner `owner@kx-e2e.kiorly.test` (group admin, tenant owner), provider "Dr KX E2E Test" (verified, availability Saturday to Thursday 09:00 to 13:00 and 16:00 to 20:00 Cairo time, one LIVE listing). The owner password is generated, stored ONLY in AWS Secrets Manager `/kx/test/e2e` key `CLINIC_E2E_OWNER_PASSWORD` and in the git-ignored `_private/DEMO_ACCOUNTS.md` (section "Live Clinic AWS accounts"). The platform lists the provider LIVE after the ops provider sync (`POST /admin/providers/sync?full=true`, also periodic). Dr Ahmed Shall Group was not touched by this step.
Tags: tenant name prefix `[TEST]`, licence `KXE2E-`, e-mail domain `kx-e2e.kiorly.test`. Removal on request: invoke the seed Lambda with `{"kxE2eOrg":"retire"}` (pauses the listing, deactivates the users, rows stay because booking and audit history are append-only), then a platform sync delists the provider; delete the key from `/kx/test/e2e`. It is in the removal list in `DEMO_DATA.md`.
Specs: `07-clinic-wiring.spec.ts` "throwaway organisation" (owner login on both Clinic hosts with a wrong-password check, `/auth/me` shows the tagged organisation and not the real one, the LIVE listing, the platform's provider list shows Dr KX E2E Test LIVE) PASSES now. `03-patient-web.spec.ts` "book a slot ..." searches the platform for the provider, takes the first slot, creates the hold, confirms with consent, checks CONFIRMED and the appointment in My appointments, and cancels in a `finally` (clean-up); it SKIPS with a message while `market.eg.live` is closed (the gate is recorded by the founder only), so the booking path itself has not been exercised live. No booking was created.

### Verification of A (28 Nov 2026)
Deploy to AWS run `46037079764` (main `80af55f0`) green: CI test, deploy, seed ("existing database content detected", dev client deactivated), smoke with `SMOKE_LOGIN_*` secrets (login, assistant, 12 organisation users). Sign-in with the NEW password returns 200 and the old one 401 on `https://clinics.test.kiorly.com` and `https://d92iz83i79c05.cloudfront.net` for `admin@drahmedshall.com` and `superadmin@kiorly.com`. The organisation still lists 12 users after the run (same as before). RDS snapshots `pre-password-rotation-20261127` and `pre-clinic-access-20261127` stay until the founder says otherwise.


## kx-test release: onboarding vertical tips (5 Dec 2026)

| Field | Value |
|---|---|
| Release | `20261205T020103Z-4e509b60` |
| Pre-dumps | `/srv/kx/backups/*-pre-ob-land-20261205T020041Z.dump` (platform, passport, pharmacy, lab, radiology, dental) |
| pharmacy-api | `707d6aa` (OB-26 pack-driven steps + type import fix; CI green) |
| lab-api | `c9bbc85` (OB-27/28 tip) |
| radiology-api/web | `f40c98f` (OB-29/32 tip) |
| dental-api/web | `fd91897` (OB-30 tip) |
| platform / passport | held at live `ba4cc8b` / `f1803e08` pending tip `38324ec` GitHub `api` integration job |
| Smoke | `platform/ops/kxtest-smoke.sh` SMOKE_FAILS=0; radiology/dental `/app` `/readyz` `/healthz` 200 |
| Static | Pharmacy + Lab web rebuilt and synced; CF invalidations `I5WFWXWTS5IP6P4HXROJ74JZD`, `I7GKCJOCSQFAD6X4VDSQZFDZ77` |
| Flags | unchanged (catalog defaults / OFF) |
| Live Clinic | not dispatched (App Runner pilot still requires founder gate for credit-repair candidate) |
| Rollback | `deploy.sh test --rollback` → previous release |

## kx-test releases 3 to 4 Dec 2026 (deploy.sh, product units as they finished)

All through `infra/tofu/deploy/scripts/deploy.sh test --tag ...` from fresh clones at the stated commits; no tofu apply, no new paid resources, no secret values written, live Clinic not touched. Before every release unit all kx-test databases were dumped (platform, passport, pharmacy, lab on 3 Dec; plus radiology and dental from 3 Dec 22:40) to `/srv/kx/backups/<db>-pre-deploy<label>-<HHMM>.dump` (checked with `pg_restore -l`). Smoke = `platform/ops/kxtest-smoke.sh` (19 checks) plus product checks, run after every release unit (c1f8bb07 and 3447ff42 share one run); every run ended `SMOKE_FAILS=0` (19/19), all containers healthy, 0 restarts, 0 OOM kills in December. Rollback for any row: `deploy.sh test --rollback` returns to the row above it (migrations are additive and stay). Flags: every flag at its catalogued default (platform `FlagValue` 0 rows, Dental `flag_state` 0 enabled); payments mock; Radiology, Dental and Pharmacy secrets (vertical, check-in, Kiorex connect and webhooks, PDF fonts) unset.

Release ids and image tags (lab-api `8ccbffb` from 3 Dec 22:40 on; passport `f1803e08` from 4 Dec 01:25 on):

| Release id | platform | passport | pharmacy-api | lab-api | radiology-api/web | dental-api/web | Notes |
|---|---|---|---|---|---|---|---|
| `20261203T164633Z-c1f8bb07` | 995324c | 282c7928 | c7c17df | 13823ed | a407f75 |  | Radiology first (memory checked), Dental not yet |
| `20261203T165053Z-3447ff42` | 995324c | 282c7928 | c7c17df | 13823ed | a407f75 | a407f75 | Radiology + Dental first release; Passport held at 282c7928 |
| `20261203T165838Z-997feaee` | 32b5d02 | 39692552 | c7c17df | 13823ed | a407f75 | a407f75 | platform 32b5d02 + Passport 39692552 |
| `20261203T180755Z-d1693d4a` | 0a074a4 | 39692552 | c7c17df | 13823ed | a407f75 | a407f75 | first apply hit SSM ipc timeout at 94% root disk; 9 unused images removed (43%), same release re-applied through SSM, applied marker matched |
| `20261203T224047Z-5471043d` | fe8ef6a | 39692552 | 8d94a2a | 8ccbffb | ad3a1b2 | ad3a1b2 | fresh clones at 4 Dec tips (cross-product run 222/222) |
| `20261204T012500Z-5e875e89` | 457b0a9 | f1803e08 | 8d94a2a | 8ccbffb | 80550ff | 80550ff | checkout CSP 4c779a9: 4 checkout/sign-in pages, 0 CSP violations |
| `20261204T014022Z-4ccd6ffc` | 457b0a9 | f1803e08 | 8d94a2a | 8ccbffb | 80550ff | a4b1e5e | Dental from kiorly-dental (ADR-107) |
| `20261204T015006Z-2f531882` | 6265ad6 | f1803e08 | 8d94a2a | 8ccbffb | 80550ff | a4b1e5e | pay metrics route; PAY_METRICS_TOKEN already in bag: metrics.prom 401 unauthenticated |
| `20261204T032005Z-dd265534` | 6265ad6 | f1803e08 | 8d94a2a | 8ccbffb | 6564c18 | a4b1e5e | migration 021 credentials |
| `20261204T032845Z-31e12eda` | 6265ad6 | f1803e08 | 8d94a2a | 8ccbffb | 37dd3e7 | a4b1e5e | migration 022; no eGFR thresholds seeded |
| `20261204T034911Z-c2d77b2a` | 6265ad6 | f1803e08 | 8d94a2a | 8ccbffb | ffc6e70 | a4b1e5e | migrations 023-027; partner holds 503 (not configured) |
| `20261204T040411Z-fc2a7daf` | 6265ad6 | f1803e08 | e0ee0be | 8ccbffb | ffc6e70 | a4b1e5e | Pharmacy 11 migrations (9 MUST rows) |
| `20261204T040707Z-ca6f1d82` | 6265ad6 | f1803e08 | e0ee0be | 8ccbffb | 9dc758e | a4b1e5e | vertical router; /vertical/v1/services unsigned 401 |
| `20261204T062322Z-4817893a` | 6265ad6 | f1803e08 | e0ee0be | 8ccbffb | 9dc758e | 764fc1b | Dental migration 012 |
| `20261204T063448Z-3461aa89` | 6265ad6 | f1803e08 | e0ee0be | 8ccbffb | 9dc758e | 54acc5a |  |
| `20261204T065729Z-9c3285f5` | 6265ad6 | f1803e08 | e0ee0be | 8ccbffb | 9dc758e | e3f9766 | workspace 363fa09 COMMS_SURVEY_BASE_URL recreated platform-api (same image) |
| `20261204T070041Z-75a6e60a` | 6265ad6 | f1803e08 | e0ee0be | 8ccbffb | 71e585d | e3f9766 | Radiology first green GitHub CI (run 47284899036); migrations 028-033 |
| `20261204T071304Z-7b0715da` | 6265ad6 | f1803e08 | d7a62ce | 8ccbffb | 71e585d | e3f9766 | Pharmacy first green GitHub CI (run 47285946340), credit-refund fix 3b986d9 |
| `20261204T071548Z-7b0715da` | 6265ad6 | f1803e08 | d7a62ce | 8ccbffb | 71e585d | e3f9766 | same images; workspace 226a78d KIOREX_SURVEY_BASE_URL for Pharmacy; /feedback 410 |
| `20261204T071939Z-695490ea` | 6265ad6 | f1803e08 | d7a62ce | 8ccbffb | 71e585d | cb0d658 |  |
| `20261204T072150Z-09057f02` | 6265ad6 | f1803e08 | d7a62ce | 8ccbffb | f1e7f9b | cb0d658 |  |
| `20261204T074109Z-3ab5bd6c` | 6265ad6 | f1803e08 | d7a62ce | 8ccbffb | 122362f | 310c2ee |  |
| `20261204T075305Z-e4552560` | 6265ad6 | f1803e08 | 1e2c3cc | 8ccbffb | 122362f | 310c2ee | Pharmacy migration wc_provider_rating; CDN does not route /vertical/* on pharmacies host (403) |
| `20261204T075904Z-7c3d7f1a` | 6265ad6 | f1803e08 | 1e2c3cc | 8ccbffb | 122362f | 241ebfa |  |
| `20261204T081231Z-47acc2a5` | 6265ad6 | f1803e08 | 1e2c3cc | 8ccbffb | 122362f | 8bfdbfd |  |
| `20261204T082302Z-4f89675d` | 6265ad6 | f1803e08 | 1e2c3cc | 8ccbffb | bc4fa79 | 8bfdbfd | Radiology migrations 034-037 |
| `20261204T114155Z-52fa8a39` | 6265ad6 | f1803e08 | a925df8 | 8ccbffb | bc4fa79 | 8bfdbfd | Pharmacy bank reconciliation migration |
| `20261204T120022Z-0dcfb9c8` | 6265ad6 | f1803e08 | a925df8 | 8ccbffb | a2e3cb0 | 8bfdbfd | Radiology migrations 038-040 |
| `20261204T120517Z-313d3aa2` | 6265ad6 | f1803e08 | 2e6623e | 8ccbffb | a2e3cb0 | 8bfdbfd |  |
| `20261204T121323Z-46ca37a6` | 6265ad6 | f1803e08 | 2e6623e | 8ccbffb | fda0d0d | 8bfdbfd | INTEGRATION_KEK fail-closed fix; host image prune (64% -> 42%) |
| `20261204T122657Z-4f321c7e` | 6265ad6 | f1803e08 | 0f110a8 | 8ccbffb | fda0d0d | 8bfdbfd |  |
| `20261204T134136Z-59987d0b` | 6265ad6 | f1803e08 | 2952e48 | 8ccbffb | fda0d0d | 8bfdbfd | Pharmacy CI run 47344575181: report CSV on engines csvWriter, stray dist-reg removed; no migration |
| `20261204T134415Z-803043ba` | 6265ad6 | f1803e08 | 2952e48 | 8ccbffb | fda0d0d | edce658 | Dental D-0 Connect deadlock fix 99d2bae (ci green; security-scan gitleaks 2 findings reported to owners); Connect routes answer 401 in ~0.05 s without session |
| `20261204T135257Z-16d40d04` | 6265ad6 | f1803e08 | b59c49f | 8ccbffb | fda0d0d | edce658 | Pharmacy CI run 47346328889: audit CSV and admin export on engines csvWriter; no migration |
| `20261204T135515Z-a1410f44` | 6265ad6 | f1803e08 | b59c49f | 8ccbffb | fda0d0d | b213556 | Dental: INTEGRATION_KEK fails closed in production (same as Radiology fda0d0d); gitleaks findings were synthetic test values (allowlisted f83316b); migration 013 (new tables) |
| `20261204T165237Z-73312629` | 6265ad6 | f1803e08 | 630688d | 8ccbffb | fda0d0d | b213556 | Pharmacy CI run 47378782303: engines 0.14.0, Kiorex Connect advice on shared adviceFor; no migration |
| `20261204T171604Z-1bf710cb` | 6265ad6 | f1803e08 | 630688d | 8ccbffb | 8b34708 | b213556 | Radiology GA (70744e8 ci red in e2e:stack; fixed in 8b34708, ci run 47383501634 green); POST /v1/public/signup: 5x 400 then 429 RATE_LIMITED, 0 organisations created; prices unset |
| `20261204T173220Z-8466d5d4` | 6265ad6 | f1803e08 | 630688d | 8ccbffb | 268af6c | 9624905 | Kiorly brand (Dental KVF 1.12.0, CI run 47387264564; Radiology GA + brand); Dental migration 014_patient_identity (new tables); lockups EN/AR/inverse 200 image/svg+xml on both; Jost .ttf served as application/octet-stream (fix sent to owners) |
| `20261204T174425Z-b518f4ed` | 6265ad6 | f1803e08 | 630688d | 8ccbffb | 22e793e | 9624905 | Radiology web nginx: .ttf served as font/ttf (nested location); css/js/svg types, CSP and nosniff unchanged; Dental .ttf still application/octet-stream until its fix |
| `20261204T174641Z-73f9e7ad` | 6265ad6 | f1803e08 | 630688d | 8ccbffb | 22e793e | ddeb635 | Dental web nginx: .ttf served as font/ttf (same nested location as Radiology); both sites now serve the brand font as font/ttf |
| `20261204T181808Z-326d45db` | ba4cc8b | f1803e08 | 630688d | 8ccbffb | 22e793e | ddeb635 | Platform: first fully green GitHub CI (run 47382413101, 7/7 jobs); 30 commits after 6265ad6; 6 migrations (additive; reference kind checks widened, 2 config rows); onboarding flags launch-locked OFF, FlagValue 0; web+ops ba4cc8b with prerender; checkout CSP 4/4; metrics.prom 401 without token; pay-infra warned before and told after |
| `20261204T183204Z-c125830f` | ba4cc8b | f1803e08 | 935fccc | 8ccbffb | 22e793e | ddeb635 | Pharmacy CI run 47396602919: contracts 1.76.0; pharmacy.credential_events launch-locked OFF; lapsed-licence ENFORCE also refuses overrides, substitutions, counselling (WARN default unchanged); no migration |

Platform held after `6265ad6` until the first green GitHub CI run (`ba4cc8b2`, shipped as `20261204T181808Z-326d45db`; `6265ad6` itself never had one, flagged by the 4 Dec verification); Dental `1b2a606`..`edce658` held until the D-0 fix (shipped as `edce658`). Passport web sign-in for Radiology and Dental on kx-test needs the `/kx/test/passport` client overrides (secret write, founder-gated). Live Clinic candidate `8e0454d6` prepared (snapshot `pre-deploy-20261204-8e0454d6-0755`), not dispatched.
