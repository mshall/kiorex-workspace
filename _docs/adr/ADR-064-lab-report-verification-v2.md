# ADR-064: Lab report verification v2 (opaque reference, platform attestation, document check, revocation)

**Status: Proposed and implemented in kiorly-lab on 30 Nov 2026; awaiting the founder's acceptance (decisions D-L03, D-L10).** First slice (L-P0-1) of the Laboratory programme (`_docs/lab/LAB_BACKLOG.md`). Follows the eRx P0 pattern (`_docs/erx`).

## Context
The Lab's public QR route used the report version's primary key as the public identifier, answered without throttle, had no revocation, exposed a hash prefix, and nothing ever compared a presented document with the stored `contentHash` (gap rows L-57..L-60). The founder's spec (S20) asks for opaque references, tamper detection, amended and revoked identification, expired or revoked grants, and an honest distinction between professional approval, platform integrity protection, legal signatures and organisational seals.

## Decision
1. A new table `ReportVerification`, one row per signed report version, created in the same transaction as the version. It holds an opaque `ref` (144 bits), a human `shortCode` (80 bits), the assurance level, the attestation and key id, and revocation columns. A trigger allows only one NULL to value change of the revoke columns and no delete.
2. **Attestation** is HMAC-SHA256 over a version-prefixed canonical string of report id, tenant, order, version, content hash and signing time, with a key from configuration that has **no default in production**. Without the key a new report is `HASH_ONLY` and is never presented as attested. A keyring (`kid`) allows rotation. Behind these functions a KMS-signed envelope can replace the HMAC (D-L10) without changing the public contract.
3. **Public answers** are `VALID`, `SUPERSEDED`, `REVOKED`, `INTEGRITY_FAILED` with an integrity field (`ATTESTATION_OK`, `NOT_ATTESTED`, `KEY_UNAVAILABLE`, `FAILED`) and the fixed statement `notALegalSignature: true`. Unknown and malformed references give one identical 404. The route is throttled in Postgres per caller address. `no-store`.
4. **Document check**: the client sends the SHA-256 of its copy; the server compares in constant time. Files are never uploaded.
5. **Revocation** by an authorised signatory with a reason, once, irreversible; revokes patient links; release and delivery refuse. Nothing is deleted.
6. **Legacy**: versions signed before this change get no row, keep the old id route, and are reported `LEGACY_UNATTESTED`. Nothing is back-filled (spec S45). Revoking a legacy version creates a revoked, `HASH_ONLY` row so its old QR also says `REVOKED`.
7. The old route's `contentHashPrefix` field is removed (no consumer in the repo; hash exposure is unnecessary).

## Alternatives rejected
- Signing PDFs with a per-lab certificate now: needs a certificate authority choice and, for legal weight, a licensed provider per country (regulatory); it would also invite the claim the spec forbids.
- Adding revoke columns to `ReportVersion`: the table is append-only by trigger and must stay so.
- Back-filling attestations for old reports: would assert authenticity nobody checked.

## Consequences
- The deployed Lab needs `REPORT_ATTESTATION_KEY` before it shows sealed reports; without it everything works and says `HASH_ONLY`.
- Key rotation is a procedure (new kid, old pair in `REPORT_ATTESTATION_OLD_KEYS`); dropping a retired key turns old attestations into `KEY_UNAVAILABLE`, which is shown honestly.
- Revocation does not yet reach Kiorex or Clinic copies (needs a contract event). Tracked in L-P1-6.
- The shared portal `verify.kiorex.com` will read a status feed of this table (D-L03); the public contract above is the shape it will federate.
- One signatory can revoke alone; a maker-checker step is open (NH-LB-052).

## Evidence
`kiorly-lab/apps/api/test/report-verification.e2e.test.ts` (10 tests, real database and PDFs), `report-verification.node.test.ts` (4), full Lab suites green after the change (see `_docs/lab/LAB_CONTINUATION.md`).
