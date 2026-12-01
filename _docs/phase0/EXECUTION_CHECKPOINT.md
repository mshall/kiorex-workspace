# Execution checkpoint

Wave: **W0 complete (baseline)**. Next: W1 core E01 to E10 verification, then W6 items that gate launch (inbox/DLQ/replay, tenant isolation suite, restore and load test plans).

Completed (30 Nov 2026):
- Read handoff s31-39, capability ownership matrix, KVF docs, platform README.
- Ran `platform` suite: 22/24 -> repaired -> 24/24 (files: `platform/test/registry.test.ts`, `platform/registry/snapshot.json` in the kiorex-v2 root repo).
- Wrote `_docs/phase0/{README,GAP_ANALYSIS,MATURITY_MATRIX,EXECUTION_CHECKPOINT}.md`, `engine-inventory.json`.

Pending: waves 1 to 8 (see GAP_ANALYSIS section 1), final scores, diagrams (existing diagrams not inventoried), regulatory matrix, launch assessment.

Decisions: no duplicate doc system (phase0 indexes existing docs); scores are estimates until tests back them; shared-package consolidation deferred to separate small commits.

Not touched: other sessions' files, any deploy, Dr Ahmed's data.

Resume: read this file, run `cd platform && npm test`, then pick the top unblocked row of GAP_ANALYSIS.

## Update (later 30 Nov 2026): waves W6/W7 partial
Done: platform suite 42/42 (event-inbox reference, tenancy structural, extensibility PoC), shared-package suites re-run green, TEST_EVIDENCE.md, FINAL_READINESS_REPORT.md (NO-GO unconditional; conditional continuation of the pilot).
Next: adopt inbox/DLQ in one product (Pharmacy first, additive migration); review WhatsAppContactWindow tenancy; Clinic/Pharmacy/Lab suite re-run; notification/AI/payment mock adapters; restore and load plans.

## Update 3 (30 Nov 2026): Gate F local drills and Gate G matrix
Done: `GATE_F_LOCAL_RESULTS.md` (three tiers, restore identical, 0 duplicate postings, rollback by restore 5.3 s), `REGULATORY_READINESS_MATRIX.md`, verdict re-issued (unchanged NO-GO unconditional). Next: API-level load on kx-test (needs founder approval), real-environment restore drill, Lab/Clinic DB drills, SAST/SCA scans.

## Update 4 (1 Dec 2026): scans, mock adapters, tenancy finding

- **SCA (executed):** `npm audit --omit=dev` on clinics-management, kiorly-pharmacy, kiorly-lab, kiorex-erx-core, kiorex-platform and kiorex-patient-identity reported 0 known vulnerabilities in each. This covers npm dependencies only, as known to the registry on the run date. It is not SAST, not a container scan and not a penetration test; those remain open (semgrep, gitleaks and trivy are not installed here).
- **Secret pattern grep (executed):** AWS key, `sk_live_`, private-key block and Slack token patterns across the tracked tree: one hit, a deliberate negative-test fixture in `e2e/test/28-growth-platform-journeys.e2e.ts` (asserts raw secrets are refused). This is a pattern check, not a full secret scan.
- **Mock providers (executed):** `platform/poc/mock-adapters.ts` (payment, notification, model ports) with 4 tests: idempotent replay never double-charges and is org-scoped, declines and invalid amounts handled, opt-out suppressed before send, PHI refused unless the model is approved. Platform suite is now 46/46.
- **Tenancy test caught a new model:** `ErxSigningKey` (eRx signing, ADR-066) has no tenant column. Reviewed: it holds public JWKs and status only, published through the platform JWKS, so it is added to the reviewed GLOBAL list with a comment. This shows the structural test works as a gate for new models.
- **Still open:** SAST, container scan, API-level load, real-environment restore, Clinic and Lab DB drills, inbox adoption in a product, WhatsAppContactWindow tenancy review.
