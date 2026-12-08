# How agents work on Kiorex and Kiorly (working method, 4 Dec 2026)

Read `_docs/LLM_HANDOFF.md` first. This page is the method one session used end to end on 4 Dec 2026 (Radiology and Dental redesign, Passport staff sign-in, nurse and physiotherapy visit plans). Follow it so parallel sessions do not collide and every claim has evidence.

## 1. Before you touch code
- `git fetch` every repo you will read. Local checkouts lag (the workspace was 62 commits behind, Clinic `main` 12). Trust the remote tip, not the folder.
- Other sessions work in the same folders at the same time. **Never edit a shared checkout that has someone else's uncommitted changes.** Make your own worktree from the remote tip:
  `git -C <repo> worktree add -b <topic> ../kiorex-v2/_wt/<topic> origin/main` (Clinic: once from `origin/main`, once from `origin/kiorex`).
- Never stash, reset, switch branches or `pkill -f` in a shared checkout. Kill only processes you started, by the PID `lsof -ti tcp:<port>` shows.
- Find what exists before building: `grep` the code and the registries (`platform/traceability/*.json`). Example: nurse care plans already existed (`nurse/care-plan.service.ts`); the new visit plans were built on them, not beside them.

## 2. Dependencies and generated code in a worktree
- **Clinic** (`clinics-management`): Prisma generates into `node_modules/.prisma` (the default output). Never run `prisma generate` through a symlink to another checkout's `node_modules`; it changes the client for every session. Run `npm ci --ignore-scripts` in the worktree, then `npm run build -w packages/field-visit`, then `DATABASE_URL=postgres://x:x@127.0.0.1:1/x npx prisma generate` in `apps/api`.
- **kiorex-platform**: Prisma output is in-tree (`apps/api/src/prisma/generated`), but the main checkout's `node_modules` can be too old for `origin/main` (missing `@kiorex/pay-contract/psp-vendors`). Run `npm ci` in the worktree.
- **kiorly-radiology**: from a worktree the browser tests cannot find axe-core by their relative paths; set `AXE_CORE_PATH=<kiorex-platform>/node_modules/axe-core/axe.min.js`. Use `KX_REQUIRE_BROWSER=1 KX_REQUIRE_ORTHANC=1` so missing tooling is a failure, not a silent skip (18 real failures were hidden by skips once).
- **kiorex-contracts**: `test/*.ts-E` files are tracked (old sed backups). Never delete them with a glob; `sed -i ''` on macOS creates no backup, so none are needed.

## 3. Databases and ports
- Never use the shared Postgres on 5433, and never ports 3000, 5173 or 5175. Use a private Postgres (this session used `127.0.0.1:55731`) with one database per task.
- Clinic integration tests: create the DB, `npx prisma migrate deploy`, `npm run db:seed`, then `DATABASE_URL=... NODE_ENV=test node --import tsx --test --test-concurrency=1 <files>`. The tenant-isolation sweep runs only with `CI=true` and a `JWT_SECRET`.
- kiorex-platform integration tests default to a database on 5433: always set `TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:<private port>/<db>?schema=public`. `npm run test:contract` uses an old jest flag; run `npx jest --selectProjects integration --runInBand --testPathPatterns 'contract|flag-off|openapi'`.
- Radiology and Dental: `RM_TEST_ADMIN_URL` and `KD_TEST_ADMIN_URL` must point at the private Postgres (their default is 5433).

## 4. Building a feature
- Keep the pure logic in its own module with unit tests (example `apps/api/src/nurse/visit-plan.ts` + `.node.test.ts`), the I/O in a service, and an integration test that drives the real services on a real database.
- New capability = new flag, **default OFF**, launch-locked when it reaches patients. Register it everywhere the repo checks: Clinic `feature-flag-keys.ts`, `flag-enforcement.ts`, `Docs/FEATURE_FLAGS.md`, `PENDING_CONTRACT_FLAG_KEYS` until contracts carry it, then `kiorex-contracts/flags/catalogue.json`.
- New HTTP route: strict DTO classes (no inline `@Body()` types), an entry in the entitlement map (`entitlements/plans-matrix.ts`), the committed OpenAPI documents (`npm run openapi:export`; marketplace routes also in `openapi/marketplace.openapi.json` and in `kiorex-contracts/openapi/kiorly-marketplace.v1.openapi.json`), and the route-policy test list for public routes.
- Contract changes are additive minor versions: bump `package.json` and `CONTRACTS_VERSION`, extend the version regexes in the tests, write the CHANGELOG entry, run `npm run generate` and `npx vitest run`.
- Migrations are additive (new nullable columns and tables, new indexes). Pick the next number or timestamp from `origin`, not from your folder.
- Booking anything: use the slot engine and the existing booking path (home visits keep their safeguards, for example a first home visit needs a verified phone or a deposit). Never write a second booking, payment, patient or notification path.
- Cross-product: the product owning the data enforces the rule (Kiorly checks `clinic.session_plans`); Kiorex maps the product's errors (`FEATURE_DISABLED`, `PLAN_*`) and stores only what it needs.

## 5. UI work
- Shared staff design system for Radiology and Dental: `kiorly-ui.css` (identical in both apps, enforced by a test). **Light theme by default for the whole platform; dark only when the person chooses it** (saved, never `prefers-color-scheme`); dark is medium grey (`#2A2A2A`, `#404040`, `#525252`, `#6B6B6B`, accent `#818cf8`), never dark blue or near-black.
- Every screen: English and Arabic (RTL, logical CSS properties, Western digits), desktop and phone (drawer navigation below 960px, 44px touch targets), keyboard reachable, axe clean (no serious or critical), a page `h1`, the side navigation as a landmark.
- Prove it: screenshots in EN and AR, light and dark, desktop and phone (`kiorly-radiology/scripts/ui-review/capture.mjs`), and drive the real flow in a browser. For a sign-in through Passport locally, a small fake OIDC server (discovery, JWKS, `/auth` redirect, `/token` with a signed ID token) is enough. Put the times or numbers the person must pick in front of them (the visit-plan calendar shows the clinician's free times with the suggestion pre-selected).

## 6. Before you push
- **GitHub Actions is the CI/CD gate for every vertical** (Pharmacy, Lab, Radiology, Dental, Platform, Passport/account, staff app CI). Push immediately; do **not** sit on a laptop full Orthanc/browser/e2e/`deploy.sh` poll. Fix known-red tests for files you touched; optional laptop mirror only when debugging a red Actions run (`npm test` / Dental `npm run ci:test`).
- Clinic `pre-push` **skips** local `ci:test` by default — GitHub Actions is the gate. Push immediately. Optional laptop mirror only when debugging CI: `FORCE_LOCAL_CI_TEST=1 git push` (needs private `DATABASE_URL` + test `JWT_SECRET`).
- Commit message: Conventional Commits; for Clinic `main` use `[skip ci]` unless the founder wants a live Deploy; for other products omit `[skip ci]` when you want CI → Deploy to kx-test. Co-Authored-By line. `git fetch` and `git rebase origin/<branch>` right before pushing; never force-push.
- **Clinic goes to both `main` and `kiorex`**: commit on a branch from `origin/main`, push to `main`, then `git cherry-pick` the commit onto a worktree from `origin/kiorex` and push that too. Deploying the live pilot needs the founder's explicit go-ahead.
- Map: `_docs/environments/GITHUB_ACTIONS_KX_TEST_DEPLOY.md`.

## 7. Reporting
- Status words only from the vocabulary (BUILT, FIXTURE_TESTED, LOCAL_E2E_TESTED, DEPLOYED, ...). Give commit SHAs and test counts; say what was not verified (for example: not deployed, not checked on a device, hosted URLs not decided).
- When a session ends, update `_docs/LLM_HANDOFF.md` sections 2, 7, 11 and 12 and this page if the method changed; then `cd platform && npm test`, fetch, rebase, push.
