// G-P1-06: failure paths whose test pointers a product owner REVIEWED as relevant, with the run that executed them (commit, time, result).
// The build resolves every entry against the test index at the audited commit (repo:file + title prefix); an entry that does not resolve is a
// discrepancy (failure-run-unresolved), so this file cannot name a test that does not exist. Keyword candidates stay listed beside them.
// Add a product's rows only from a run you executed; never copy a result from another session.

const PHARMACY_RUN = { repo: "kiorly-pharmacy", commit: "cdfcdfc", ranAt: "2026-12-03T13:17:24Z", result: "PASS", suite: "API e2e 465/465, unit 418 (+1 skipped), private PostgreSQL 18, synthetic data" };
const ph = (file, title) => ({ ...PHARMACY_RUN, file: `apps/api/test/${file}.e2e.test.ts`, title });

const RADIOLOGY_RUN = { repo: "kiorly-radiology", commit: "8c8a376", ranAt: "2026-12-03T13:10:17Z", result: "PASS", suite: "per-file node --test at the tip, private PostgreSQL 16, synthetic data, browser on: referral-intake 5, inbound-inbox 8, scheduling-invariants 5, resilience 14, web-ris 11, manual-upload-ingest 2, security 16, comms-hub 8, partner-api 9, ledger-gate-d 7; Dental practice 8, ledger-gate-d 7, controlled-rx 6; all passed, none skipped" };
const rad = (file, title) => ({ ...RADIOLOGY_RUN, file: `apps/api/test/${file}.e2e.test.ts`, title });
const den = (file, title) => ({ ...RADIOLOGY_RUN, file, title });

export const FAILURE_RUNS = {
  "F1-conflict": [ph("patient-identity", "shared household phone: two different people get two records"), ph("g-p1-07-identity-events", "flag ON: a new customer sharing a phone emits PatientIdentityConflictDetected")],
  "F1-cross-tenant": [ph("tenant-isolation-sweep", "tenant B (owner, all permissions) calling EVERY route never receives tenant A's rows")],
  "F3-verify-fail": [ph("e16-dispense-closure", "identity: a request naming another patient than the prescription's is refused")],
  "F3-controlled": [ph("e16-dispense-closure", "controlled: a controlled eRx line at dispensing is 422 CONTROLLED_NOT_PERMITTED"), ph("e16-controlled-erx", "an item flagged controlled by the issuer is refused and nothing is stored"), den("apps/dental-api/test/practice.e2e.test.ts", "E16: controlled medicines are never drafted, issued or handed to eRx"), den("packages/dental-domain/test/controlled-rx.test.ts", "issue re-checks: a draft that became controlled under a newer list cannot be issued")],
  "F3-duplicate-dispense": [ph("e16-dispense-closure", "single dispense: 6 parallel completions with different keys")],
  "F3-expiry": [ph("e16-dispense-closure", "expiry: an eRx that expires after sign-off cannot complete")],
  "F3-replay": [ph("e46-uniform-inbox", "flag ON: applied once under sequential and parallel duplicates"), ph("erx-signature", "altered drugs, quantity, validity or prescriber after signing is INVALID")],
  "F3-cancel-race": [ph("e16-order-events", "Kiorex cancel racing 'ready'"), ph("e16-order-events", "counter cancel racing completion of the same dispensing")],
  "F3-partial": [ph("e16-dispense-closure", "partial fulfilment follows the organisation policy")],
  "F3-stock": [ph("e16-order-events", "counter cancel racing completion of the same dispensing"), ph("e29-e32-money", "E30: a return retried with the same idempotency key")],
  "F3-privacy": [ph("e16-order-events", "each event is enqueued once, validates against the contract, and carries no PHI")],
  "F3-standalone": [ph("e2e-standalone-offline", "STANDALONE: walk-in sale, paper Rx dispense and PO to goods receipt work")],
  "F6-webhook-retry-dup": [ph("e29-e32-money", "E30: pay-by-link success webhooks in parallel"), ph("providers", "public webhook: bad / missing / stale signatures are 401, valid applies once")],
  "F6-signature": [ph("providers", "public webhook: bad / missing / stale signatures are 401")],
  "F6-refund": [ph("e29-e32-money", "E30: a card refund uses a deterministic PSP idempotency key"), ph("e29-e32-money", "E31: refunds never exceed payments on any sale")],
  "F6-maker-checker": [ph("e27-three-way-match", "ENFORCE: payment refused until a second person accepts")],
  "F6-ledger-invariant": [ph("gate-d-financial-invariants", "seed ${seed}: 30 mixed operations keep D1 to D6 after every step"), ph("gate-d-financial-invariants", "positive control: the checker detects a projection that drifted"), rad("ledger-gate-d", "D5: ledger rows cannot be updated, deleted or truncated"), rad("ledger-gate-d", "D6: three seeded runs of ~30 mixed operations"), den("apps/dental-api/test/ledger-gate-d.e2e.test.ts", "D5: ledger rows cannot be updated, deleted or truncated"), den("apps/dental-api/test/ledger-gate-d.e2e.test.ts", "D6: three seeded runs of ~30 mixed operations")],
  "F6-concurrency": [ph("gate-d-financial-invariants", "D6: a customer credit payment retried with its idempotency key"), ph("e27-three-way-match", "supplier payments: 5 parallel retries with one idempotency key post once")],
  // Radiology (receiving side for F5 referral and consent rows; the Clinic issuing side is the Clinic's) and Dental, kiorly-radiology 8c8a376
  "F5-referral-lifecycle": [rad("referral-intake-flow", "race: a cancellation that arrives after booking stops the examination from starting"), rad("referral-intake-flow", "race: a supersession blocks the old version"), rad("inbound-inbox", "out-of-order and repeated deliveries converge")],
  "F5-consent-revoked": [rad("referral-intake-flow", "consent revocation: announced referrals for that patient stop (CONSENT_REVOKED)"), rad("referral-intake-flow", "ADR-102: a Clinic merge moves announced referrals to the survivor")],
  "F5-capacity": [rad("scheduling-invariants", "eight parallel requests for one machine and one time: exactly one wins"), rad("scheduling-invariants", "seeded random load on two machines"), rad("scheduling-invariants", "breakdown: the machine stops taking bookings")],
  "F5-screening": [rad("web-ris", "Pre-exam in the browser: ID checked, safety screening by the radiologist")],
  "F5-study-match": [rad("resilience", "PACS outage, retry, duplicates, corruption and patient mismatch"), rad("manual-upload-ingest", "a manual DICOM upload on an acquired exam links the study")],
  "F5-report-correction": [rad("resilience", "report amendment: patient keeps the original until the amendment is released"), rad("security", "report integrity and authorization: only the assigned verified radiologist signs")],
  "F5-critical": [rad("resilience", "critical findings: fallback channel required"), rad("comms-hub", "hub down during a critical finding")],
  "F5-viewer-access": [rad("security", "image access: needs permission and a reconciled study")],
  "F5-pacs-outage": [rad("resilience", "PACS outage, retry, duplicates, corruption and patient mismatch")],
  "F5-no-pacs-copy": [rad("partner-api", "1.36.0 read-through: released reports of the linked patient only"), rad("security", "no PHI leaks into the outbox: events carry ids only")],
};
