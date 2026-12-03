# @kiorex/engines

Capability-engine contracts and runtimes shared by the Kiorex and Kiorly products (ADR-099, ADR-100). Pure, dependency-free and I/O-free: policy (E02), config precedence (E07), consent (E19), terminology (E20), care pathway (E21), clinical safety rules (E22), procurement and three-way match (E27), reconciliation (E32), claims (E34), engagement (E40), AI orchestration (E42), access-controlled retrieval (E43), event inbox (E46) and SLO burn rate (E50), plus the extracted runtimes: audit hash chain with seal and verify over an `AuditStore` port (E48, `auditChain`), the async inbox runner over an `InboxStore` port (E46, `inboxRunner`), request statistics and the availability SLO report (E50, `requestStats`), the maker-checker decision (E02/E22/E24, `makerChecker`) and the policy parity helper (E02, `policy.parityMismatches`).

- **Source of truth:** `../platform/engines/*.ts`, tested by `../platform/test` (`cd platform && npm test`).
- **Build:** `node build.mjs` compiles to CommonJS and type declarations in `dist/`. `npm pack` makes `kiorex-engines-<version>.tgz`.
- **Consume:** copy the tarball into the product's `vendor/` and add `"@kiorex/engines": "file:../../vendor/kiorex-engines-<version>.tgz"`; then `import { procurement, reconcile, slo } from "@kiorex/engines"`.
- **Release rule:** always bump the version before re-packing; lock files record the tarball hash, so a same-version rebuild is silently ignored.
- **Consumers today:** Pharmacy (tier decision, three-way match), Lab (reconciliation matching, SLO maths). Not adopted by any product: the other engines.

## Rule: engines are shared, never copied (ADR-100)

Before writing reusable runtime code in a product, look here. If it is missing, add it to `../platform/engines` as pure logic plus a small port (storage, clock), test it in `../platform/test`, bump the version, and adopt it; the product supplies only an adapter (about 30 lines). A copy fails the architecture fitness test (rule D1).

### Ports a product implements

| Engine | Import | Port (implement over your DB) | Product code left |
|---|---|---|---|
| E48 audit | `import { auditChain } from "@kiorex/engines"` | `auditChain.AuditStore`: `checkpoints`, `latestCheckpoint`, `rows(orgId, after, upTo)`, `insertCheckpoint` (return `"CONFLICT"` on a unique seq clash) | Prisma store, `sealAudit(store, orgId, {marginMs})` / `verifyAudit(store, orgId)` from your controller, your own `audit.seal` row |
| E38/E39 communications (ADR-101) | `commsClient` | `commsClient.CommsOutboxStore`: `enqueue` (unique orgId + idempotencyKey), `claimDue(now, limit, leaseMs)` (FOR UPDATE SKIP LOCKED), `update`; reference DDL `COMMS_OUTBOX_DDL`; an HTTP function `CommsHttp` (fetch with a timeout) | `new CommsClient({baseUrl, productKey, secret, http})`, `new CommsDispatcher(store, client)` ticking from your scheduler, `verifyCommsCallback` + `parseCommsStatusEvent` in your callback route, `sendWithLocalFallback` for SAFETY_ALERT, `shadowDiff` in shadow mode. Products never hold provider credentials. |
| Kiorly Pay G15 secrets | `secretStore` | `secretStore.SecretStorePort` (`get(path)`, optional `getPrevious(path)`); adapters shipped: `AwsSecretsManagerStore` (SigV4 over the injected `HttpTransport`), `HuaweiCsmsStore` (ShowSecretVersion, X-Auth-Token), `LocalDevStore`, `EnvStore` | `createSecretResolver(bindingFromEnv(env), {transport, awsCredentials \| huaweiToken, env})` at boot, `assertAll(refs)` as the readiness gate, `resolve("secret:/kiorex/<env>/<purpose>")` returns a redacting `SecretHandle` (`reveal()` only where the value is used), `resolveForVerification` for webhook HMACs during rotation, `invalidate` on rotation events. Configuration holds neutral `secret:` references; the environment picks the cloud (`SECRET_STORE`). |
| E46 inbox | `inboxRunner` | `inboxRunner.InboxStore<Tx>`: `find`, `save` (upsert), `applyOnce` (claim row and handler in ONE transaction), `resetDead`, optional `isDuplicateError` | Prisma store, `new InboxRunner(store)`; `register`, `run`, `deliver`, `replayAndApply`; your list query and audited replay route |
| E50 SLO | `requestStats` | none (state only): `new ApiStats()` per process | middleware calling `stats.record(...)`; `GET /ops/slo` returns `availabilityReport(stats, {name, target})` |
| E22/E24 maker-checker | `makerChecker` | none | `decideMakerChecker({state, makerId}, {id, qualified}, pendingState)`, map the codes to your messages |
| E02 parity | `policy` | none | `policy.parityMismatches(roleTable, permissions)` must be `[]` |

### Test kit: `import { tenantSweep, routePolicy, ledger, archFitness } from "@kiorex/engines/testkit"`

- `tenantSweep` (E03): `routesFromOpenApi`, `buildInventory`, `makeLeakDetector`, `assertCoverage`, `detectorSeesOwnData`, `crossTenantSweep`, `lowPrivilegeSweep`, `wideningSweep`, `unauthenticatedSweep`, `assertUnchanged`. You supply two seeded tenants, the OpenAPI document and a bound `Caller` per actor.
- `routePolicy` (E02): `auditRoutePolicies(routes, reviewedSignedInOnly)`; `collectNestRoutes(nestSymbols, app, {IS_PUBLIC, REQUIRES_PERM})` for Nest products.
- `ledger` (E31): exact decimal-string `sum/eq/cmp`, `assertBalanceMatchesEntries`, `assertWithin`, `assertReplayPostsNothing`, `expectedCash`, `assertPaymentsCover`.
- `archFitness`: `productFitness({root, moduleRoots, baseline})` returns `{engineImports, modules, duplicates}` each with `found`, `fresh`, `fixed`. Copy `kiorly-pharmacy/apps/api/src/arch-fitness.node.test.ts` and `arch-baseline.json` as the starting point; `UPDATE_BASELINE=1` regenerates the baseline once, after that it may only shrink.
