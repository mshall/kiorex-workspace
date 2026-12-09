# Product and engine adoption matrix: `@kiorex/patient-identity` (V4.1 Phase B)

Updated 9 Dec 2026. Evidence labels: BUILT, FIXTURE_TESTED, DEPLOYED, UNVERIFIED. Nothing here is live enablement; identity flags stay OFF.

Package `@kiorex/patient-identity` **0.3.0**, tgz sha256 `531b537032255e22e8dd0c071865dbfcf439fba388ae470f50a095c5909389e3`, npm integrity `sha512-DMpp3PGFy6p4XNsC3mJqWV7rKWnXbK6Q6Nm0Ai1qRs4HZd6EDrw1cRFk3vve8K20dcEU6H3glAyAWcXFFaEaKw==` (source commit `d30fcc4`, built and packed with `npm run pack:vendor`, smoke-installed from the tarball in a clean directory under both `require` and `import`). Every consumer vendors the same tarball and the same lock integrity.

| Consumer | Before | Pin now | Commit | Real runtime imports (verified by grep) | Server-side policy enforcement | Tests run before push |
|---|---|---|---|---|---|---|
| kiorex-patient-identity | 0.2.3 | 0.3.0 (source) | `d30fcc4` | n/a | n/a | vitest 303 pass; tsc clean |
| kiorex-platform | 0.2.0 | 0.3.0 | `444f3d73` | Passport (`HmacKey` type), new `src/empi/prisma-empi-persistence.ts` (EmpiInvariantError, EmpiPersistence) | durable EMPI store (B1), no API yet | api unit 2558 pass (1 boundary facade fixed); `empi-persistence.int.spec.ts` 10 pass x3 on real PostgreSQL |
| kiorly-pharmacy | 0.2.3 | 0.3.0 | `a21472e` | `customers/patient-identity.ts` (match, completeness, policy resolve, modes) | **dispensing**: `assertDispensingPatient` refuses no patient / retail_otc / unknown workflow / blank name (409). Customer create and Rx-only POS lines still outside the shared policy | unit 7 pass; e2e (dispense closure, customers, identity, erx-unidentified) 26 pass on a quiet DB; full e2e 565/566 (e39 outbox flake passes alone twice); new `b4-dispensing-registration-policy` 3 pass |
| kiorly-lab | 0.2.0 | 0.3.0 | `dca9505` | `orders/patient-identity.ts`, `registry/duplicates-scored.ts` (match, `assessCompleteness` on a client-supplied workflow: unknown now blocks) | none beyond match response (OPEN) | tsc clean; identity e2e 6 pass |
| kiorly-radiology | 0.2.0 | 0.3.0 | `85ce3b5` | `patient-identity.ts` (match, completeness) | `registerPatientCore` keeps the PHONE_NAME_DOB `confirmPatientKey` gate (preserved). Policy L1 needs `sex`, API still treats it as optional (OPEN). No web UI step for confirmPatientKey (OPEN) | suite 382 tests: 342 pass, 0 fail, rest skipped (no browser tooling) |
| kiorly-dental | 0.2.0 | 0.3.0 | `8920767` | `dental-api/src/identity.ts` (match, mask) | none (OPEN) | tsc clean; dental-api integration 242 tests, 241 pass, 0 fail |
| clinic main | 0.2.3 | 0.3.0 | `5e465a9f` | `patient-identity/*` (events, relationships, national id, match gate, completeness assessment endpoint) | assessment endpoint only (OPEN) | typecheck api+web clean; api unit 2230 (1 env-only DB-URL case verified green with DATABASE_URL); patient-identity integration 61 pass |
| clinic kiorex | 0.2.0 | 0.3.0 | `de9546ce` | same | same | typecheck clean (same change, cherry-picked and lock conflict resolved by hand) |
| kiorly (Staff App) | none | none | | no runtime import; identity by API | n/a | n/a |
| kiorex-account | none | none | | no runtime import | n/a | n/a |

## Not yet adopted anywhere (honest list)
- Server-derived evidence records feeding `assessAssurance` on a live path (only the package function and tests exist).
- Shared registration UI/schema adapter, Arabic/English no-phone/unknown/emergency flows, duplicate-review UI.
- Platform `KiorlyPatientLink` backfill into `EmpiMaster/EmpiMapping` (needs an approved migration), account claim, guardian delegation tables.
- Offline or central-unavailable reconciliation queue.
- CI runs (9 Dec): identity `48310435663` success; lab CI `48314202660` success, kx-test deploy `48315862266` success; radiology ci `48314212802` success, kx-test deploy `48315273583` success; dental ci `48314192388` success, kx-test deploy `48314967192` success; platform ci `48311534091` and clinic `Deploy to AWS` `48313778549` in progress at writing; pharmacy `a21472e` CI `48316093173` in progress; clinic `kiorex` `de9546ce` has no run (branch not CI-triggered).

## Financial Intelligence (V4.2, 9 Dec 2026)
`@kiorex/engines` 0.22.0 shared layer: BUILT and FIXTURE_TESTED. Adopted by no product yet (each vertical session owns its adapter). See `FINANCIAL_INTELLIGENCE_INTEGRATION_CONTRACT.md`.
