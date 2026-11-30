# Radiology programme: continuation file

Updated 30 Nov 2026. Read this first when resuming.

## State (30 Nov 2026, after the follow-up pass)
- Repo `mshall/kiorly-radiology` (private) exists and is pushed. Workspace docs pushed. 109 automated tests green (see RAD_TEST_RESULTS.md), typecheck clean.
- Built since stage 1: Postgres-backed API (apps/api: RLS, exclusion constraint, outbox, hash-chained audit, referral to report flow, payments mirror, critical findings worker, image-access tokens, HTTP router), Edge Gateway core, FHIR mapping, security/resilience/HTTP e2e suites, traceability matrix, runbook drafts, AI agent mapping, ADR-075.
- Founder said to proceed on all pending items: recorded in RAD_FOUNDER_DECISIONS (defaults adopted for engineering only).

## Pass 2 done (30 Nov 2026)
- R-P0-4 contracts: kiorex-contracts 1.19.0 published locally (commit 3092f32): RadiologyReferralIssued/Cancelled/Superseded, RadiologyReportReleased, RadiologyCriticalFindingEscalated.
- R-P0-5: Orthanc REST adapter, Kiorex Pay adapter (live keys refused), inventory port with in-memory implementation: `packages/adapters`, fake-server tested only. No container pulled.
- R-P0-6/7: no-build web UI (`apps/web`, EN/AR RTL, dark mode, reception/technician/radiologist/configuration) served at /app with strict CSP. Basic forms only: no calendar, no image viewer, no report templates yet.
- Not done, on purpose: Clinic issue side and Kiorex marketplace side (both change shared schema, openapi and module files that the Lab and eRx sessions edit in parallel, and Clinic main deploys on push); proposed as separate sessions.

## Next (in order)
1. R-P0-2b NestJS controllers and Prisma mapping over the existing facade; OpenAPI export; Kiorex Passport auth adapter (needs a Passport client: human).
2. R-P0-4 Clinic issue side (contracts part DONE in 1.19.0) reusing the eRx snapshot and prescriber gate.
3. R-P0-10 Kiorex marketplace side (imaging service type, provider verification, search, booking against the radiology API).
4. R-P0-6 and R-P0-7 UI: reception, technician, radiologist workspace, super-admin configuration.
5. R-P0-5 Orthanc adapter against a LOCAL container after the founder confirms the image source and re-verification of version, licence and CVEs.
6. Extend architecture fitness functions to the live products (needs FD-R09).

## Blockers (all external to engineering)
- B-1 Google Drive sync (no write attempted).
- B-2 Real equipment, real PACS, clinical staff acceptance, regulatory, privacy and medical-device assessment.
- B-3 Kiorex Passport client, KMS keys, real PSP, WhatsApp and SMS providers (go-live pass), cloud provisioning and storage cost approval.
- B-4 Clinical review of screening rule content; Egyptian self-booking allow-list; counsel on referral signatures and funds flow.

## Coordination notes
- No Lab, Pharmacy, Clinic or Kiorex code was changed. Lab session owns kiorly-lab and the Lab gateway core. kiorex-erx-core (root, untracked) belongs to eRx work.

## Verification commands
`cd kiorly-radiology && npm install && npm test && npm run typecheck` (needs local Postgres on 5433, user postgres/postgres; creates and drops throwaway databases).
