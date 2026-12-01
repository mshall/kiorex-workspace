# Kiorly Radiology: completion report (1 Dec 2026)

Scope: close every gap in `RAD_DENTAL_MOBILE_AND_GAPS.md` and `RAD_BACKLOG.md` that can be closed in code, make Radiology a production-shaped product, and be honest about what cannot be closed in code. Companion documents: `RAD_PRODUCT_ARCHITECTURE.md` (six diagram types, API table, patient-app specification), `RAD_EXTERNAL_ITEMS.md` (founder, counsel, vendor, regulator actions), `RAD_RUNBOOKS.md`.

**Nothing was deployed, no `tofu apply` was run, no live data (Dr Ahmed's Clinic data included) was read or changed, migrations are additive (005 only adds), no secrets were created.** Commits: `kiorly-radiology` main e103502 (backend), b5c55aa (web console), fb3b760, d2093df (production mode, seed, alerts); `kiorly` (staff app) main 7d0672c; `kiorex-workspace` main (this report and the other documents). All with `[skip ci]`.

## Test results (real numbers, run in this session)

| Suite | Result |
|---|---|
| `kiorly-radiology` `npm test` (9 workspaces) | **290 tests: 289 pass, 0 fail, 1 skipped** (the skipped one is the alert-runbook anchor check when the workspace repo is not checked out next to the repo; run with `RAD_RUNBOOKS_PATH` it passes, 2/2) |
| of which `radiology-api` (HTTP, RLS, security, resilience, browser) | **123 pass, 0 skipped**: includes 10 new real-browser Playwright tests for the console (4 end-to-end flows, 5 axe-core runs over all workspaces in light English, dark English, light Arabic RTL, dark Arabic RTL and a 375px phone, and the public pages in both languages and schemes) next to the existing Schedule and Integrations browser tests |
| `radiology-domain` | 29 pass (event contract list now 15, manifest agrees) |
| `kiorly` staff app, full Jest | **589 pass, 69 suites, 0 fail** (21 new tests for Radiology actions and screens) |
| `npm run typecheck` (radiology) and `tsc --noEmit` (staff app) | clean |
| Browser tooling | Chromium via Playwright, axe-core 4 (from the sibling repos); Postgres 16 on 5433 (throwaway databases per test file) |

## Gap list: status

| # | Gap (from the Radiology and Vertical Framework session) | Status |
|---|---|---|
| 3 | Patient app: released reports and images | **Radiology side BUILT and tested** (list, report, printable document, image token when the centre allows, patient share, notification on release). **Platform proxy and app screens NOT BUILT**: specification in `RAD_PRODUCT_ARCHITECTURE.md` section 8; a follow-up session proposal accompanies this report. |
| 5 | Drag-to-reschedule calendar | **BUILT** (day grid per machine in the centre's time zone, drop handler, keyboard move with the same server checks, auto-confirm of the new booking). A native mouse drag was not started by headless Chromium here, so the drop is tested by dispatching the browser's drag events (E-14). |
| 5 | Per-centre report templates | **BUILT** (versioned, EN/AR, apply into an open draft only, built-in neutral set at onboarding) |
| 5 | Peer review | **BUILT** (gate enforced in the database check at sign time, self review refused, return with comment, queue, reassignment) |
| 5 | Sealed PDF with public verification | **BUILT**: sealed document (printable HTML, EN/AR RTL) and a Latin-text PDF; public code check shows no content; amendments mark the old code superseded; tamper test. Arabic server-side PDF needs a shaped font (E-13), the HTML print path covers it. |
| 5 | Embedded OHIF pane in the report editor | **Partly**: "Open images" launches the proxied viewer from the editor in a new tab. Embedding in an iframe is deliberately not done (the console's CSP is `frame-ancestors 'none'` and `default-src 'none'`); the viewer remains labelled for review, not primary diagnosis (E-2). Dictation: not built (needs a speech provider and a decision on clinical use). |
| 6 | Production auth (Passport OIDC) | **BLOCKED** on the Passport client (E-5). `RM_MODE=production` exists, has no dev sign-in and fails closed. |
| 7 | NestJS and Prisma | Not done, unchanged decision (ADR-075 deviation: large, regression risk, no user-visible gain). The HTTP layer is a thin router over an application facade, so controllers can wrap it later. |
| 8 | Real equipment, PACS, sensors | External (E-1, E-3) |

## Everything in the brief, item by item

| Brief item | Status |
|---|---|
| Worklist, scheduling, modality worklist | BUILT: technician and radiologist worklists with actions, day calendar, reschedule, MWL per machine (DICOM items, stable Study UID per accession, AE title), MPPS handler that can never start an exam past the gates. Network DICOM listener: not built (E-3). |
| Study and report workflow, addendum, critical results | BUILT: draft, peer review, sign, release, addendum and amendment (new versions, supersede), critical results with escalation worker, phone fallback, acknowledgement screen, KPIs. |
| Templates | BUILT |
| RIS billing hooks | BUILT: one charge per completed exam (idempotent, never gates care), void with reason, invoices with sequential numbers, accounting CSV without patient names. Insurance claims: not built (E-7). |
| Patient and referrer sharing | BUILT: consent basis, expiry (1 to 168 hours), revoke, access count and audit trail, patient self-service share, public share page (secret kept out of the address bar). |
| PACS and Drive to production grade | Unchanged from the earlier session (FIXTURE_TESTED); production mode fails closed when no PACS is configured. Vendor and Google verification are E-1 and E-9. |
| Audit, RBAC, tenant isolation, consent | BUILT and tested: every new action audited; RLS on every new table; department scope on reads; new service-only permission `radiology.gateway`; consent required to share. |
| Notifications | BUILT: transactional queue, worker with backoff and dead letter, appointment reminders, per-centre opt-out, status endpoint. Provider: E-6. |
| NestJS controllers that remain | Not done (see gap 7). |
| Ops console pages | BUILT inside the Radiology web console (Overview KPIs, Bookings, Technician, Reporting, Critical, Billing, Configuration with templates, policy, machines, onboarding). The Kiorex ops console (`kiorex-platform/apps/ops`) is a different repository and was not changed. |
| Staff-app screens (full, not read only) | BUILT: technician actions, report editor, critical results with acknowledge, reception booking actions, EN/AR, 589 tests green. Not run on a device or simulator in this session. |
| EN/AR with RTL, accessibility, empty, error, loading states | BUILT and axe-checked on the console; every refusal code the API raises for these flows has an English and Arabic message. |
| Onboarding of a radiology org through super-admin | BUILT as `POST /v1/admin/onboard` and a console form (Kiorly administrators); everything starts OFF. The Kiorex ops console entry for it is not built. |
| Seed and demo data | BUILT: `scripts/seed-demo.ts`, tested through the public API. |
| Runbooks, monitoring | BUILT: 17 runbook sections, `/healthz`, `/readyz`, token-protected `/metrics` (no PHI, no tenant labels), 10 Prometheus alert rules checked against the metrics the API exposes. Not exercised in a drill, not connected to any Prometheus. |
| Remove "experimental" labelling | DONE: the preview badge is gone from the console header; the one remaining notice (viewer for review, not primary diagnosis) is regulator-dependent and stays (E-2). Flags that remain: PACS DICOMweb, Drive, marketplace and the master switch (launch-locked, gate evidence). |
| Documentation with diagrams | `RAD_PRODUCT_ARCHITECTURE.md`: architecture, order-to-report sequence, exam and report state machines, ER, deployment, swimlane (Mermaid). |

## Defects found and fixed on the way

1. Re-submitting a report for review after it was returned did nothing (the transition key was reused). Fixed in the domain with a regression test.
2. The previous web "claim a referral" form sent `proof` where the API reads `patientProof`; the draft form sent `{text}` where the API needs `{language, technique, findings, impression}`. Both replaced.
3. Rescheduling creates a new booking in REQUESTED; the calendar now confirms it, otherwise a moved appointment silently lost its confirmation.
4. Day views addressed the day in UTC; they now use the centre's time zone (`organizations.timezone`, default Africa/Cairo) and the staff app shows the centre's clock.
5. A route registered after the generic booking event route would have been unreachable; ordering fixed and covered by the browser test.

## Verified versus unverified

**Verified by tests in this session:** everything in the test table above, including a real Chromium for the web console and public pages, axe-core for WCAG 2.1 A/AA and best practice in the five modes, tenant isolation, sealed report tamper detection, consent and revocation of sharing, billing idempotency, MPPS safety, notification retry and dead letter, demo seed through the API, production adapters failing closed.

**Not verified (do not claim):** any real PACS, modality, Google account, notification or payment provider, Passport sign-in; the Android and iOS builds of the staff app (Jest only); the native pointer drag; load, soak, backup and restore drills; accessibility with a screen reader (axe is automated only); the Arabic wording by a native clinical reviewer; the legal status of the seal (E-4); clinical content of templates (E-10).

## Founder and counsel actions

See `RAD_EXTERNAL_ITEMS.md` (E-1 to E-14). Highest value first: E-5 (Passport client), E-6 (notification provider), E-4 (counsel on the e-signature), E-2 (viewer classification), E-1 and E-3 (a vendor PACS and one real modality for a joint test day), E-8 (a platform session for the patient app).
