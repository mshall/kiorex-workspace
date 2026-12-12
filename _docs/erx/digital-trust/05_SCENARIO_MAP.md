# WP11: the 40 end-to-end scenarios

Source of truth: `platform/test/erx-scenario-map.json`, checked by `platform/test/erx-scenarios-e2e.test.ts` (map integrity, workspace proofs verified by file and marker, composed journey tests). Proofs in other repos are verified when `KIORLY_REPOS_ROOT` points at a folder of sibling checkouts; otherwise they are listed, not re-run.

Status words: GREEN = a passing automated test covers the scenario at the stated level; PARTIAL = covered only in part. GREEN never means legally approved, clinically validated, regulator eligible, externally integrated or production enabled. Every scenario here runs on mock providers and synthetic data. The spec rule "all critical scenarios must pass before production activation" is satisfied for engineering evidence (Gate A) only; Gates B to F stay open.

| # | Scenario | Status | Proof | Limit |
|---|---|---|---|---|
| 1 | Doctor creates an ordinary prescription | GREEN | clinic:`apps/api/src/clinical/erx-p0.integration.test.ts` | Clinic CI only; not re-run by this suite |
| 2 | Clinical safety alert is triggered | GREEN | workspace:`platform/test/safety-rules-unified.test.ts`; clinic:`apps/api/src/clinical/cl02-rx-safety.integration.test.ts` | Rules are UNREVIEWED synthetic until Gate C |
| 3 | Doctor resolves or overrides an eligible alert | GREEN | workspace:`platform/test/safety-rules-unified.test.ts`; clinic:`apps/api/src/clinical/cl02-rx-safety.integration.test.ts` | Override evidence is built; clinical content not validated |
| 4 | Doctor digitally signs the prescription | GREEN | workspace:`platform/test/erx-scenarios-e2e.test.ts`; erx-core:`test/signing-session.test.ts`; clinic:`apps/api/src/clinical/erx-signing.integration.test.ts` | Mock provider only. No real certificate, no real provider, no legal validity claim |
| 5 | Patient receives and views the prescription | GREEN | platform:`apps/web/src/__tests__/rx-wallet.test.tsx` | Wallet screen flagged OFF; no push or SMS delivery is verified |
| 6 | Pharmacist verifies the prescription | GREEN | pharmacy:`apps/api/test/erx-wp5-workstation.e2e.test.ts`; platform:`apps/api/src/rx-verify/rx-verify.unit.spec.ts` | Closed-network sandbox; verification panel is never GREEN by design |
| 7 | Pharmacist dispenses the full authorized quantity | GREEN | pharmacy:`apps/api/test/erx-wp5-workstation.e2e.test.ts` |  |
| 8 | Pharmacist partially dispenses | GREEN | pharmacy:`apps/api/test/erx-entitlement-ledger.e2e.test.ts`; pharmacy:`apps/api/test/erx-wp5-workstation.e2e.test.ts` |  |
| 9 | Another eligible pharmacy dispenses the remainder | GREEN | pharmacy:`apps/api/test/erx-entitlement-ledger.e2e.test.ts`; pharmacy:`apps/api/test/erx-wp5-workstation.e2e.test.ts` |  |
| 10 | Two pharmacies attempt concurrent dispensing | GREEN | pharmacy:`apps/api/test/erx-entitlement-ledger.e2e.test.ts`; pharmacy:`apps/api/test/erx-wp5-workstation.e2e.test.ts` | Real database in Pharmacy CI |
| 11 | Doctor revokes an unfulfilled prescription | GREEN | erx-core:`test/machines.test.ts` |  |
| 12 | Doctor replaces a signed prescription | GREEN | erx-core:`test/machines.test.ts` |  |
| 13 | Revoked prescription presented for dispensing | GREEN | erx-core:`test/machines.test.ts`; pharmacy:`apps/api/test/erx-wp5-workstation.e2e.test.ts` |  |
| 14 | Prescription expires before dispensing | GREEN | erx-core:`test/machines.test.ts` |  |
| 15 | Signed content modified maliciously | GREEN | erx-core:`test/rxv2.test.ts` |  |
| 16 | Structured data differs from signed document | GREEN | erx-core:`test/rxv2.test.ts` |  |
| 17 | Signing certificate expires | GREEN | workspace:`platform/test/digital-trust-engine.test.ts` | Mock certificate chain; no real PKI |
| 18 | Signing certificate is revoked | GREEN | workspace:`platform/test/digital-trust-engine.test.ts` | Mock revocation; no real OCSP or CRL |
| 19 | Signing provider becomes unavailable | GREEN | workspace:`platform/test/digital-trust-engine.test.ts`; erx-core:`test/signing-session.test.ts` |  |
| 20 | Provider callback is forged | GREEN | workspace:`platform/test/digital-trust-engine.test.ts` | Mock HMAC scheme; a real provider scheme is unknown (X-register) |
| 21 | Provider callback delivered repeatedly | GREEN | workspace:`platform/test/digital-trust-engine.test.ts` |  |
| 22 | Patient declines pharmacy data sharing | GREEN | workspace:`platform/test/country-policy.test.ts`; workspace:`platform/test/erx-scenarios-e2e.test.ts` | Consent capture UI in Pharmacy intake is existing; policy default is UNVERIFIED |
| 23 | Pharmacist attempts unauthorized substitution | GREEN | pharmacy:`apps/api/test/erx-wp5-workstation.e2e.test.ts` |  |
| 24 | Controlled medication blocked by regulatory policy | GREEN | workspace:`platform/test/country-policy.test.ts`; workspace:`platform/test/safety-rules-unified.test.ts` | Controlled class list is a fixture; regulator list needed (founder item) |
| 25 | Cross-tenant access attempted | GREEN | clinic:`apps/api/src/e03-tenant-isolation.integration.test.ts`; workspace:`platform/test/erx-scenarios-e2e.test.ts` | Structural tenancy test guards the shared ledger tables |
| 26 | Cross-country unauthorized access attempted | PARTIAL | workspace:`platform/test/erx-scenarios-e2e.test.ts` | Policy and residency engines refuse; no live multi-country deployment exists to test against |
| 27 | Unauthorized administrator attempts clinical modification | GREEN | workspace:`platform/test/digital-trust-engine.test.ts`; erx-core:`test/machines.test.ts` |  |
| 28 | Payment succeeds but medication cannot be dispensed | GREEN | pharmacy:`apps/api/test/erx-wp5-workstation.e2e.test.ts` | Payment is mock; refund path is the existing Pay flow |
| 29 | Medication delivery legally disabled | GREEN | workspace:`platform/test/country-policy.test.ts`; pharmacy:`apps/api/test/erx-wp5-workstation.e2e.test.ts` |  |
| 30 | National integration unavailable | GREEN | workspace:`platform/test/national-gateway.test.ts` | No national API is assumed to exist; mock only |
| 31 | Sandbox config accidentally selected in production | GREEN | workspace:`platform/test/digital-trust-engine.test.ts` |  |
| 32 | AI attempts an unauthorized clinical action | GREEN | workspace:`platform/test/erx-ai-guard.test.ts` |  |
| 33 | Professional licence becomes invalid | GREEN | workspace:`platform/test/digital-trust-engine.test.ts`; erx-core:`test/machines.test.ts` |  |
| 34 | Patient uses a pharmacy outside the Kiorly network | GREEN | pharmacy:`apps/api/test/erx-wp5-workstation.e2e.test.ts` | The panel states the limit; no cross-network check exists or is claimed |
| 35 | Verification meets an unknown regulatory policy | GREEN | workspace:`platform/test/country-policy.test.ts`; platform:`apps/api/src/rx-verify/rx-verify.unit.spec.ts` |  |
| 36 | Signing succeeds but the response is lost | GREEN | workspace:`platform/test/digital-trust-engine.test.ts`; erx-core:`test/signing-session.test.ts` |  |
| 37 | Dispensing succeeds but event publication is unavailable | GREEN | pharmacy:`apps/api/test/erx-entitlement-ledger.e2e.test.ts` |  |
| 38 | Dispensing correction after fulfilment | GREEN | pharmacy:`apps/api/test/erx-entitlement-ledger.e2e.test.ts` |  |
| 39 | Approved policy changes while a prescription is active | GREEN | workspace:`platform/test/country-policy.test.ts` |  |
| 40 | Old signed prescription verifies after provider migration | GREEN | workspace:`platform/test/digital-trust-engine.test.ts` | Mock providers only; a real migration is untested |
