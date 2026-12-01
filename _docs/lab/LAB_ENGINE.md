# Laboratory engine: architecture, ownership, regulation, gateway, hardware

Everything about how the Laboratory engine is built. Status and open work: `LAB_STATUS.md`. Staff and patient manuals: `LAB_MANUALS.md`.

> Consolidated 1 Dec 2026 from 9 documents (see `_docs/DOC_MAP.md`). Status labels in each part are unchanged; the earlier files stay in git history.

## Contents of this document

1. Laboratory programme: architecture diagrams
2. Laboratory programme: ownership and authority map
3. Laboratory programme: regulatory architecture
4. Laboratory programme: FHIR R4 mapping summary
5. Kiorly Lab Gateway: contract and operations
6. Kiorly Lab Gateway: threat model
7. Lab hardware compatibility (Kiorly Lab Gateway)
8. Laboratory programme: hardware matrix
9. Laboratory programme: AI agent roadmap (update)

---

## Laboratory programme: architecture diagrams

_Former file: `_docs/lab/LAB_ARCHITECTURE.md`_

30 Nov 2026. Section 48 documentation set. Drawn from what is in code and the ADRs (064, 065, 080 to 092); nothing here is deployed. Companion: `LAB_ENGINE.md` (who owns which record), `LAB_ENGINE.md`. Mermaid renders in GitHub and most editors.

### 1. Products and channels
The Laboratory Engine is the existing `kiorly-lab` domain (ADR-065); it runs standalone or connected. Kiorex is an optional channel over signed HMAC events and the outbox. No cross-product code imports.

```mermaid
flowchart LR
  subgraph LabSite[Lab site]
    AN[Analyzers] -->|MLLP / ASTM / serial / folder| GW[Lab Gateway agent<br/>outbound-only, encrypted queue]
  end
  GW -->|HTTPS, per-gateway key| LAB
  subgraph LAB[kiorly-lab: Laboratory Engine]
    API[Lab API Nest+Prisma] --- DB[(Lab database<br/>append-only ledgers)]
    WEB[Lab staff web / mobile work app]
    API --- OB[Outbox]
  end
  CLIN[Kiorly Clinic<br/>electronic lab order snapshot] <-->|signed events, contracts 1.18.0| KX
  OB -->|signed HMAC events| KX[Kiorex platform<br/>wallet, comparison, booking, Pay, ops]
  KX -->|InboundLabOrder + electronicOrder envelope| API
  PAT[Patient web / mobile] --> KX
  PUB[Public verify page /verify and /r/token] --> API
  STORE[Lab storefront /s/name] --> API
  EXT[External doctor] -->|partner HMAC intake| KX
```

Standalone mode: no outbox rows, no partner traffic (`admin-analytics.e2e`, integration e2e scenario N).

### 2. Electronic lab order to released result (connected, scenarios B/C/H/I)
```mermaid
sequenceDiagram
  participant D as Doctor (Clinic)
  participant C as Clinic API
  participant K as Kiorex
  participant P as Patient
  participant L as Lab
  D->>C: issue order (gate, policy, consent, duplicate check)
  C->>C: immutable snapshot v1, SHA-256, PLATFORM_ATTESTED
  C-->>K: LabOrderIssued (outbox)
  P->>K: choose lab, book exactly the ordered tests, pay
  K->>L: InboundLabOrder + electronicOrder {id, version, digest}
  L->>L: verify digest, version, validity, cancel/supersede (fail closed)
  L-->>K: LabOrderStatusChanged (labOrderId)
  K-->>C: forwarded status (no Kiorex subject)
  L->>L: collect, analyse, validate, sign report
  L-->>K: LabResultReleased / LabStructuredResultsShared (consent evidence)
  K-->>C: results to ordering doctor, wallet for patient
  L-->>K: LabCriticalEscalated
  C-->>L: LabCriticalAcknowledged (via Kiorex)
  L-->>K: LabReportRevoked (if ever)
```

### 3. Inside the Lab: result to released report
```mermaid
flowchart TD
  O[Order] --> S[Specimen: custody events, global id]
  S --> R[Result entry: manual or analyzer]
  AN2[Gateway ingest] --> MD{Message dedupe<br/>rawHash unique}
  MD -->|new| UM{Specimen matched?}
  UM -->|no| UQ[Unmatched queue: human assigns or dismisses]
  UM -->|yes| R
  R --> QC{QC gate<br/>DB re-checks}
  QC --> V[Technical + clinical validation<br/>delta, measuring range, auto-verify rules]
  V --> SG[Authorised signatory signs<br/>licence no.]
  SG --> RV[ReportVersion append-only<br/>content hash + verification ref + attestation]
  RV --> REL[Release: consent per channel, OTP link, vault]
  RV --> CR[Critical result chain<br/>escalation, read-back, on-call fallback]
  RV -.revoke.-> RVK[Revoked: never deleted, public answer REVOKED]
```

### 4. Gateway data path (ADR-081, ADR-091)
```mermaid
flowchart LR
  A[Analyzer] --> L[Listener]
  L --> Q[AES-256-GCM queue on disk]
  Q -->|ACK only after durable write| A
  Q --> U[Uploader: retry, backoff, breaker]
  U -->|x-gateway-id/key, idempotencyKey kx1:sha256| I[/analyzers/gateway/ingest/]
  U --> DL[Dead letters, sealed]
  I --> LAB[(Lab: AnalyzerMessage, UnmatchedResult)]
```
No inbound port from the internet. Status page is loopback only.

### 5. Report verification (ADR-064)
```mermaid
flowchart LR
  QR[QR / typed code on the PDF] --> PV[Public verify, throttled, uniform 404]
  PV --> ST{status}
  ST --> V1[VALID] & V2[SUPERSEDED] & V3[REVOKED] & V4[INTEGRITY_FAILED]
  DOC[Holder's PDF] -->|SHA-256 in browser, never uploaded| PV
```
Shows: lab name, version, signed time, assurance level, `notALegalSignature`. Never patient data, never the hash.

### 6. Lab Network (ADR-089) and facility verification (ADR-087)
```mermaid
flowchart LR
  A[Sending lab] -- invite code --> B[Partner lab]
  B -- offer --> Q[Frozen quote] --> RF[Referral order + consent + specimens]
  RF --> RC[Receipt by global specimen id] --> RS[Results back: read-only, performing lab named]
  RS --> INV[B2B invoice] --> PAY[Payer records payment; issuer confirms] --> DSP[Disputes]
  F[Lab submits licence + evidence] --> R1[Ops reviewer 1 proposes] --> R2[Different reviewer confirms] --> VER[VERIFIED]
```
No payment rail exists; verified/accredited labels appear only after two platform reviewers.

---

## Laboratory programme: ownership and authority map

_Former file: `_docs/lab/LAB_OWNERSHIP_AUTHORITY.md`_

30 Nov 2026. "Authority" = the one system whose record counts; copies are labelled copies. Extends the table in `LAB_STATUS.md` section 1.3 with what is now built.

### 1. Data authority
| Object | Authority | Copies and what they may do | Evidence |
|---|---|---|---|
| Patient, lab-side order, specimen, result, report version | The Lab tenant (`orgId` scoping, app-level) | Kiorex wallet: released, versioned copies only; withdrawn when the Lab revokes | `tenancy-rbac.e2e`; ADR-076, 080 |
| Electronic lab order | Issuing Clinic (immutable snapshot, SHA-256) | Lab working copy after verifying digest/version/validity; Kiorex keeps status and the issuer's envelope | ADR-086, 088, 092 |
| Order for an external doctor | Kiorex intake record (partner HMAC) | Lab verifies as for any order; never forwarded to a Clinic | ADR-079, 092 |
| Report authenticity, revocation | The issuing Lab | Public verify shows status only; wallet and Clinic copies marked WITHDRAWN on `LabReportRevoked` | ADR-064, 080 |
| Facility verification and accreditation state | Decision made in the Lab on two platform reviewers' signed decisions; Kiorex ops proposes and confirms (maker-checker) | Kiorex displays "verified" only from a VERIFIED, unexpired record | ADR-087, 092 |
| Policy rules (restricted tests, retention, critical window) | The lab's own versioned rules, proposer and approver differ | None shipped for Egypt (counsel needed) | ADR-087 |
| Payment and commission | Kiorex Pay for MARKETPLACE-origin orders; Lab invoices for standalone | Commission only for `origin = MARKETPLACE` | ADR-078; `commission-rate.e2e` |
| Device message | Gateway queue until cloud ACK; then Lab `AnalyzerMessage` (raw hash) | Gateway keeps sealed dead letters | ADR-081, 091 |
| Wallet structured values | Kiorex vault (patient-owned) | Shares and caregiver access are grants, revocable | ADR-076 |
| Catalogue | Lab (own tests); Kiorex reference mirror is read-only | LOINC mapping needs licence acceptance | ADR-063 |

### 2. Who may act (Lab roles; `StaffRole` in the Lab schema)
OWNER, LAB_DIRECTOR, AUTHORIZED_SIGNATORY, TECHNOLOGIST, PHLEBOTOMIST, RECEPTION, BRANCH_MANAGER, SUPERVISOR, FINANCE. Navigation and routes are permission-gated (see `kiorly-lab/Docs/LAB_STAFF_SCREENS.md`).

Maker-checker pairs (the proposer can never be the approver):
| Action | Maker | Checker |
|---|---|---|
| Report revocation (2+ signatories) | one signatory | a different signatory |
| Policy rule | proposer | a different person |
| Facility decision (platform side) | ops user | a different ops user |
| HARDWARE_VALIDATED badge | evidence entrant | owner or director only; DB refuses without evidence, validator, date |
| Competency assessment | assessor | never the person assessed (DB check) |
| Reflex test added by amendment | requester | someone who can validate results |

### 3. Code ownership (who edits what; one writer at a time)
| Stream | Repo and paths |
|---|---|
| Lab engine, gateway, web | `kiorly-lab` (`apps/api`, `apps/gateway`, `apps/web`) |
| Contracts | `kiorex-contracts` (merge first for anything cross-product; 1.18.0) |
| Clinic orders | `clinics-management` `clinical/*` (branch `kiorex`, then `main`) |
| Kiorex diagnostics, wallet, ops | `kiorex-platform` (`diagnostics/`, `lab/`, `records/`, `ops`) |
| Docs and ADRs | workspace `_docs/lab`, `_docs/adr` (ADR numbers via `scripts/adr-new.sh`) |
Standing rule: no cross-product imports (KX-01); the contract package is the only shared code.

### 4. Never decided by code
`market.eg.live` and launch-locked flags (`kiorex.lab_bookings`, `kiorex.diagnostic_wallet`, `kiorex.lab_compare`, `kiorex.lab_orders`, `kiorex.lab_order_intake`, `kiorex.wallet_ocr`) are founder decisions with gate evidence. On-call and critical chain membership is the lab's decision (D-L06).

---

## Laboratory programme: regulatory architecture

_Former file: `_docs/lab/LAB_REGULATORY_ARCHITECTURE.md`_

30 Nov 2026. **Engineering description, not legal advice and not a regulatory position.** Nothing here has been reviewed by counsel or any regulator. Open items: NH-LB-014, 024, 056; D-L01, D-L02, D-L04, D-L10, D-L12.

### 1. Four different things the product must never blur
| Concept | What it is in this product | What it is not |
|---|---|---|
| **Professional approval** | A named, licensed signatory (licence number recorded) signs the report in the Lab; for revocation a second signatory approves where two exist | Not proof of the licence's validity: `signatoryLicenceNo` is entered by the lab; no registry integration (L-16, regulator) |
| **Platform integrity attestation** (`PLATFORM_ATTESTED`) | HMAC-SHA256 seal over report id, org, order, version, content hash, signed time, written in the same transaction as the report version (ADR-064). The same label is used for electronic lab orders (SHA-256 snapshot) | Not a legal signature, not an organisational seal, not identity proof of the signer. The public page prints `notALegalSignature: true` |
| **Legal / qualified signature or seal** | **Absent.** Needs a licensed trust-service provider per country (L-61, P2) and a founder/counsel decision (D-L04) | Nothing in code produces one |
| **Facility verification / accreditation** | A state machine (ADR-087): the lab submits evidence, two different platform reviewers decide; accreditation shown as "claimed by the lab (not verified)" until verified, "expired" after its end date | Not a regulator's licence; no official registry link; no Egyptian rule list shipped |

### 2. Assurance levels on a report (never upgraded afterwards)
`PLATFORM_ATTESTED` (key present at signing) · `HASH_ONLY` (no key at signing; hash comparable, no seal) · `LEGACY_UNATTESTED` (signed before ADR-064; no back-fill). Key custody: `REPORT_ATTESTATION_KEY` from the secrets manager; KMS-held key per market is D-L10 (open). A dropped retired key shows `KEY_UNAVAILABLE`, never "verified".

### 3. Controls that exist (with evidence)
Append-only report versions and audit log (DB triggers); revocation once-only (trigger) with maker-checker; consent per release channel; consent evidence required to send structured values to the vault; QC gate re-checked in the database; prescriber-verified gate on electronic orders (default ENFORCE, fail closed); restricted tests blocked unless authorised; no auto-initiated chargeable test (reflex needs authorisation); public verify throttled with uniform 404; synthetic data only; standalone tenants emit no events.

### 4. What is awaiting people, not code
| Item | Who |
|---|---|
| Documents that prove a lab in Egypt; who approves (D-L01, NH-LB-024) | counsel, QA, founder |
| Referral-only tests, home-collection list, retention, critical-result window (D-L02, NH-LB-056) | counsel, medical |
| Legal signature or seal provider (L-61); order signature trust level (D-L04) | counsel, provider |
| Pathologist sign-off: reference intervals (NH-LB-013), QC rules (NH-LB-005), measuring ranges and `<`/`>` reporting (NH-LB-054), validation gate (NH-LB-027), microbiology breakpoints (NH-LB-041) | pathologist |
| Counsel memo before `kiorex.lab_bookings` unlocks (D-L12, NH-LB-014) | counsel, founder |
| Medical-device software classification of any result-interpretation or AI feature | regulatory consultant (not assessed) |
| Data-protection position: on-premises PHI copy in the gateway queue; residency (`data-cells.json`) | counsel |
| Accreditation (e.g. ISO 15189 or local body) | the lab and its body; the product only stores evidence and does not accredit |

### 5. Wording rules for every screen, PDF and document
Say "platform integrity attestation", never "digitally signed" without qualifying. Say "prescriber verified by the issuer" or "NOT verified". Say "claimed by the lab" for unverified accreditation. Never write certified, approved, compliant or validated for hardware, clinical content or regulation.

---

## Laboratory programme: FHIR R4 mapping summary

_Former file: `_docs/lab/LAB_FHIR_MAPPING.md`_

30 Nov 2026. **Mapping only. No FHIR server, no FHIR resource is produced by running code, and no conformance validator was run** (decision D-L09 default; backlog L-P1-13 not started). Grep of the code finds FHIR only in comments and an API summary string in `kiorex-platform/apps/api/src/diagnostics/{lab-orders.service.ts,diagnostics.controller.ts}`. What exists today is HL7 v2 result parsing (ORU^R01) and ASTM in `kiorly-lab/apps/api/src/modules/analyzers/parsers.ts`, and a LOINC field on catalogue items. Version recommended: R4 (Egypt and GCC interoperability), unconfirmed with any partner.

### 1. Electronic order to ServiceRequest (source: `kiorex-platform/Docs/DIAGNOSTICS_AND_WALLET.md`; snapshot in `clinics-management/Docs/LAB_ORDERS_CLINIC.md`)
| Our field | FHIR R4 | Note |
|---|---|---|
| `labOrderId` (`<id>:vN` for versions) | `ServiceRequest.identifier` | version N+1 `replaces` N |
| ISSUED / CANCELLED / SUPERSEDED | `status` active / revoked / revoked + `replaces` | |
| (constant) | `intent = order` | |
| priority ROUTINE/URGENT/STAT | `priority` routine/urgent/stat | |
| test code (+ LOINC when mapped) | `code` (coding) | free text tests are unmapped and flagged |
| patient claim | `subject` | no Kiorex identifier leaves to the Clinic |
| prescriber, licence | `requester` (licence as identifier) | `PLATFORM_ATTESTED`, not a legal signature |
| `issuedAt`, `validUntil` | `authoredOn`, `occurrenceDateTime` (upper bound) | validity from policy, 30 day fail-safe |
| clinical info | `note` | |
| specimen type | `specimen.type` | |
| fasting | `patientInstruction` | |

### 2. Results to Observation / DiagnosticReport (wallet record fields)
| Our field | FHIR R4 |
|---|---|
| analyte value, original unit | `Observation.valueQuantity` (value, unit) |
| UCUM unit (allow-list; unknown omitted) | `valueQuantity.system = http://unitsofmeasure.org`, `code` |
| original interval | `Observation.referenceRange` |
| method (instrument) | `Observation.method` |
| performing lab, branch | `Observation.performer` |
| collected / released | `effectiveDateTime`, `issued` |
| flags | `interpretation` (as the lab's own flag, not a clinical reading) |
| report version, `verifyRef` | `DiagnosticReport.identifier`, `result[]` |
| status VERIFIED / UNVERIFIED / WITHDRAWN | `final` / (not mapped: external uploads are not lab-issued) / `entered-in-error` |
| specimen, custody | `Specimen` (accession = global specimen id) |

### 3. Gaps and rules
- Not mapped: Task, Provenance, ImagingStudy, microbiology organism/antibiotic structure (generic OBX path does not interpret it), `DiagnosticReport` signature element (no legal signature exists).
- Unit comparison follows the wallet's unit families; trends need same method and same family, otherwise separate series.
- Needs before any claim: a reference validator run, a partner to test with, the founder's D-L09 answer, LOINC licence acceptance and data import.
- Do not describe the platform as "FHIR compliant" or "FHIR certified" anywhere.

---

## Kiorly Lab Gateway: contract and operations

_Former file: `_docs/lab/LAB_GATEWAY.md`_

30 Nov 2026. Software: `kiorly-lab/apps/gateway`. Decision: ADR-091 (cloud side ADR-081). Threat model: `LAB_ENGINE.md`. Hardware status: `LAB_ENGINE.md` (`HARDWARE_VALIDATED: none`). Nothing is deployed or installed anywhere; all data in tests is synthetic.

### 1. What it is
A small agent on a PC in the lab. Analyzers connect to it on the lab LAN (HL7 v2 over MLLP, ASTM E1381/E1394 over TCP), by serial cable, or by dropping files in a folder. It stores every message in an encrypted local queue, then uploads to the Lab API with a per-gateway credential. **It has no inbound port from the internet** and does not interpret clinical content.

```
analyzer --(MLLP / ASTM / serial / file)--> [listener] -> pipeline -> [AES-256-GCM queue on disk] -> uploader --HTTPS--> Lab API /analyzers/gateway/ingest
                                    ^ ACK only after the durable write                      retry, backoff, breaker, dead letters
```

### 2. Device-facing behaviour
| Situation | HL7 v2 over MLLP | ASTM (low level) | Effect |
|---|---|---|---|
| Stored durably | `MSA|AA|<control id>|stored` | ACK (frame carrying the `L` record is ACKed after the write) | queued |
| Identical message already waiting | `AA` "duplicate stored" | ACK | stored once |
| Local queue full or write error | `MSA|AE|...|retry` | NAK | device retries; nothing lost silently |
| Structurally malformed (no `MSH`, no `H` record, empty, oversize) | `MSA|AR` | NAK | not queued; an encrypted copy goes to the dead-letter store |
| Bad checksum, wrong frame number, no ENQ | n/a | NAK | device retransmits; a retransmitted accepted frame is ACKed, never appended twice |
| Line contention (ENQ while receiving) | n/a | NAK | |
| Connection lost mid-message | n/a | n/a | nothing stored; device resends |

The ACK means **stored on the gateway**. It does not mean the Lab accepted or processed it; unknown specimens, unknown codes and QC failures are handled by the Lab (unmatched queue, QC gate) and shown there.

Also supported: ASTM raw records over TCP without ENQ/STX framing (`framing: "raw"`, optional one-byte ACK/NAK reply), serial ports through the `SerialPortLike` interface (in-memory fake included, real `serialport` loaded lazily and optional), and a watched folder (polling; file removed or archived only after the durable write; malformed files removed after an encrypted copy is dead-lettered).

### 3. Cloud contract (paths under the API base URL, e.g. `https://<lab>/api/v1`)
#### Existing (ADR-081)
| Endpoint | Request | Notes |
|---|---|---|
| `POST /analyzers/gateway/ingest` | headers `x-gateway-id`, `x-gateway-key`; body `{ instrumentId, protocol, payload, idempotencyKey }` | `idempotencyKey` = `kx1:` + SHA-256 hex of `instrumentId`, NUL, exact payload (68 chars; API accepts 8 to 120). Response: ingest outcome + `duplicateMessage`, `usedPreviousKey`, `unmatched`. |
| `POST /analyzers/gateway/heartbeat` | same headers | `{ ok, gatewayId, usedPreviousKey, serverTime }`. Used to tell a revoked credential from an unreachable cloud. |

Response handling by the agent:
| HTTP | Agent action |
|---|---|
| 200 | acknowledge locally (delete from queue). `duplicateMessage` is counted. A parsed status of `FAILED` is still delivered (stored in the Lab) and counted as `cloudFailedMessages`. |
| 401 `GATEWAY_KEY_EXPIRED` | state `KEY_EXPIRED`: uploads stop, data kept, status says "rotate the key". |
| 401 (generic, covers revoked, unknown id, wrong key, expired grace) | tries the staged key if any; otherwise a heartbeat. Two consecutive 401s with a failing heartbeat: state `CREDENTIAL_REJECTED` ("revoked or rejected"): uploads stop, data kept, status page says so. Resumes by itself when a new credential is stored. A 401 while the heartbeat is unreachable is **not** treated as revocation. |
| 402 / 403 (`PLAN_REQUIRED`, flag off) | state `BLOCKED`, slow retry, status shows the code. |
| 400 / 404 / 413 / 422 | permanent: that message goes to the dead-letter store, the next one continues. |
| 408 / 425 / 429 / 5xx / timeout / network | retry at the head (order kept): exponential backoff with full jitter (1 s to 5 min), `Retry-After` honoured, circuit breaker opens after 5 consecutive failures and half-opens after 30 s. |

#### Additive headers (sent now, ignored by today's API)
`x-gateway-timestamp` (ms epoch), `x-gateway-nonce` (random), `x-gateway-signature: v1=<hex HMAC-SHA256>` over `v1\nMETHOD\npath\ntimestamp\nnonce\nsha256(body)` keyed with `sha256(gateway key)` (the value the API already stores as `keyHash`). Reference verifier with skew window and nonce cache: `src/cloud/signing.ts`. The key header remains the authentication; a database leak that exposes `keyHash` must not be enough on its own, so the API must keep requiring the key header when it starts verifying signatures.

#### PROPOSED, not in the API (need an ADR-081 follow-up)
| Endpoint | Purpose |
|---|---|
| `POST /analyzers/gateway/enrol` body `{ code, agentVersion }` → `{ gatewayId, key, expiresAt, instruments[] }` | Exchange a one-time, short-lived code created in the Lab app for the per-gateway credential. 401 for unknown, used or expired code. |
| `GET /analyzers/gateway/worklist?instrumentId=` → `{ items: [{ specimenBarcode, tests[], patientRef, priority }] }` | Pending orders for host queries. `patientRef` is opaque. |
Until they exist, use `credentials set` with the id and key shown once in the Lab app. The local stub (`src/simulator/stub-cloud.ts`) implements both so the agent side is tested.

Worklist: `WorklistService` downloads through a `WorklistSource`, caches encrypted, refuses a stale cache (12 h default), and can build an ASTM `O` record; the device simulator provides an in-memory source. **Answering `Q` records or HL7 `QRY` from an analyzer is not wired.**

### 4. Credential lifecycle
1. **Enrol**: `KIORLY_GATEWAY_ENROL_CODE=... kiorly-lab-gateway enrol` (or code on stdin; never on the command line) once the API offers it; otherwise `KIORLY_GATEWAY_ID=gw-... kiorly-lab-gateway credentials set < key-file`.
2. **Rotate without downtime**: in the Lab app press rotate (old key stays valid for the grace window, default 60 min), then `kiorly-lab-gateway credentials stage < new-key` on the lab PC while the agent runs. The agent tries the new key first, falls back to the old one, promotes on first success. The status page warns "stage the new key" while the cloud reports the previous key in use.
3. **Revoke**: in the Lab app. The agent detects it within about two upload attempts, stops, keeps the data and shows it.
4. **Expire** (90 days): same as revoke, with the message "rotate".
All credential material is sealed with the queue key. Keys are never logged and never put on a command line.

### 5. Local data
`<dataDir>/queue/*.q` (sealed messages), `dead/*.dl` (sealed dead letters, reasons sealed too), `corrupt/` (files that fail authentication, counted, never silently deleted), `credentials.enc`, `worklist-*.enc`. Limits: 50 000 messages or 512 MB by default; at 80 % the status page warns; at 100 % devices get AE/NAK. Dead letters are capped (10 000) and the drops are counted. Commands: `dead` (list: seq, time, instrument, reason; no payloads), `dead requeue <seq>`.

### 6. Status page and logs
`http://127.0.0.1:8787/` and `/status.json`, `/healthz`: loopback only (non-loopback bind and non-loopback Host header refused). Counts and states: uploader state and message, circuit breaker, queue depth, bytes, pressure, dead letters, corrupt files, received/stored/duplicate/malformed/backpressure, uploaded, retries, last upload, previous-key warning, listeners. **No patient data, specimen ids, payloads or credentials.** Logs are one JSON line per event with an allow-list of primitive fields; PHI-looking strings are redacted by the logger as a second line of defence.

### 7. Updates
`kiorly-lab-gateway verify-release <dir>` checks `release.json`: Ed25519 signature by a pinned key (revocable by key id), product, not future-dated, strictly newer than the running version, minimum-current-version, every file's SHA-256 and size, and refuses paths that escape the directory. It installs nothing. Procedure: `apps/gateway/RELEASE.md`.

### 8. Test evidence (30 Nov 2026)
`npm run test -w gateway` in `kiorly-lab` (node:test, no network, loopback only). Counts are in the final hand-over report and in the commit messages of `apps/gateway`. The integration file drives simulated devices over real sockets through the whole agent into a local stub of the ADR-081 endpoints that parses with the **real** `apps/api` parsers.

### 9. What needs physical devices or other people
- A real analyzer or a vendor simulator per model; the vendor interface specification and the licence that enables host communication (see `LAB_ENGINE.md`).
- Real serial hardware and the `serialport` package on the lab PC OS.
- A pilot lab PC: Windows service wrapper or Linux unit, firewall rules, time sync, disk encryption, keychain or credential-file key provisioning; endpoint security software that may scan the queue folder.
- The API follow-ups: enrol and worklist endpoints, signature verification, `\S\`-style escape decoding in units, unit-versus-analyte validation, and a way to show the gateway's reported state (heartbeat carries none yet).
- Order download to instruments (per vendor), time-zone handling of device timestamps, and microbiology structured results.
- A security review and penetration test of the agent and of the release pipeline; legal review of the data-protection position for the on-premises copy of PHI (encrypted queue).

---

## Kiorly Lab Gateway: threat model

_Former file: `_docs/lab/LAB_GATEWAY_THREAT_MODEL.md`_

30 Nov 2026. Scope: the agent in `kiorly-lab/apps/gateway`, the lab PC it runs on, and its link to the Lab API. Out of scope: the Lab API internals (ADR-081), analyzer firmware, the lab LAN's own controls. Method: assets, trust boundaries, STRIDE-style walk. This is an engineering analysis, not a security audit or penetration test; none has been done.

### Assets
PHI in transit and at rest on the lab PC (results, patient and specimen ids); the gateway credential (can post results for the lab's instruments); the queue key; the integrity of results (a forged or replayed result is a patient-safety issue); availability (loss of results); the release signing key (code execution on every lab PC).

### Trust boundaries
1. Analyzer network → agent listener (untrusted bytes, semi-trusted peers).
2. Agent → internet → Lab API (TLS, hostile network).
3. Lab PC OS and local users → agent files and status page.
4. Release machine → lab PC (supply chain).

### Threats and controls
| # | Threat | Control in the agent | Residual risk |
|---|---|---|---|
| T1 | Someone on the lab LAN sends forged results to the listener | Optional peer IP allow-list; bind to the analyzer-network address (wildcard bind refused); connection cap; idle timeout; size limits. The Lab still applies specimen matching, QC gate and dual control. | The analyzer protocols have no authentication; anyone who can spoof an allowed IP on the LAN can inject. Network segmentation is the real control (lab responsibility). |
| T2 | Malformed or oversize input crashes or exhausts the agent | Incremental decoders with a byte cap, structural checks, per-connection errors contained, dead-letter cap, queue caps with backpressure. | Fuzzing has not been done. |
| T3 | Internet attacker reaches the agent | No inbound internet port exists; only outbound HTTPS. Status page is loopback-only and checks the Host header. | A compromised lab PC or a misconfigured container publish can expose the listeners; documented. |
| T4 | Network attacker reads or alters uploads | HTTPS required by the config loader (http only for localhost). Additive request signature gives integrity and replay detection once the API verifies it. | The API does not verify signatures yet; today's integrity relies on TLS. Certificate pinning is not implemented. |
| T5 | Replay of a captured upload | Idempotency key = message hash; the API dedupes on `rawHash` and the key. Signature nonce and timestamp (once verified server-side). | A byte-identical legitimate re-run result is treated as a duplicate by design (ADR-081). |
| T6 | Theft of the disk or of backups exposes PHI | AES-256-GCM per message, file name as AAD, credentials and worklists sealed; no plaintext PHI in logs or status. Key from env, credential file or OS keychain. | The key and the data live on the same machine: a root or administrator attacker on the running PC can use the agent's key. Full-disk encryption is still required. Folder-exchange input files are plaintext until consumed (deleted by default); `archive` mode keeps plaintext and is discouraged. |
| T7 | Tampering with queue files | GCM authentication; failures move the file to `corrupt/` and are counted. | An attacker with the key can forge entries; deleting files is detectable only by the device's own records and the Lab's counts. |
| T8 | Credential theft | Sealed at rest; never logged; never on a command line; per-gateway so one site's loss does not expose another; 90-day expiry, rotation without downtime, instant revocation, stop-and-say behaviour. The credential only allows posting for the gateway's own site's instruments (ADR-081). | A stolen credential is valid until revoked. Revocation is noticed by the agent only when it tries to upload. |
| T9 | Poisoned update | Ed25519 signed manifest, pinned keys, key revocation list, per-file hashes, no downgrade, path-escape refusal; verification happens before anything is staged. | The signing key is the crown jewel (see RELEASE.md). No automatic download or install exists yet; operators stage releases by hand. |
| T10 | Log or status data leak | Allow-list of primitive fields, deny-list of PHI keys, redaction of message-like strings, counts only on the status page. | A future developer adding a field named innocently; covered by a test that scans logs, status and disk after a full run. |
| T11 | DNS rebinding or browser attack against the local status page | Loopback bind, Host header check, GET only, CSP, no secrets on the page. | Local users can still read counts. |
| T12 | Data loss on power cut or crash | fsync of file and directory before ACK; atomic rename; temp files cleaned at start; sequence continues from disk. | Hardware that lies about fsync; UPS is advised. |
| T13 | Time manipulation breaks freshness checks | Signature skew window is 5 minutes (server side). | A lab PC with a wrong clock will have signed requests refused once verification is on; time sync is an install requirement. |
| T14 | Insider on the lab PC disables logging or the agent | Out of scope for the agent; OS-level controls. | Accepted; the Lab sees `lastSeenAt` per gateway. |
| T15 | Wrong result attributed to a patient | The agent never rewrites ids, codes or units; mapping and matching are in the Lab with an unmatched queue. | Unit escapes and unit/analyte mismatches are not caught by the API today (follow-ups). |

### Not covered
Instrument-side security, physical access to the lab PC, the Lab API's multi-tenant isolation, denial of service at the cloud, supply-chain attacks on Node.js itself (the agent has no npm runtime dependencies to attack; the OS and Node must be patched), and any regulatory classification of the software (requires counsel).

---

## Lab hardware compatibility (Kiorly Lab Gateway)

_Former file: `_docs/lab/LAB_HARDWARE_COMPATIBILITY.md`_

30 Nov 2026. **HARDWARE_VALIDATED: none.** No instrument of any manufacturer has been connected to the Kiorly Lab Gateway. Nothing in this table is a claim that a product works.

Status vocabulary (same as the cloud registry in ADR-081; the registry can only be raised with an evidence reference, `HARDWARE_VALIDATED` only by the owner or director with evidence):

| Status | Meaning |
|---|---|
| SIMULATED | Only our own simulator exercised the generic protocol. Default. |
| FIXTURE_TESTED | Protocol parsing and framing exercised against fixture messages written from a vendor interface specification that we hold under licence. No instrument involved. |
| PROTOCOL_TESTED | (cloud registry) tested against a vendor-supplied simulator or a bench instrument with a written test report. Not reached by anything in this repository. |
| HARDWARE_VALIDATED | Run on a real instrument at a real site with a signed validation record. **None.** |

### Manufacturer table

"Protocol families" are what the vendor is publicly known to offer in general; it is not a statement about any model, firmware or LIS-interface licence we have. Each row needs the vendor's own interface specification for the specific model before fixtures can be written from it.

| Manufacturer | Status today | What would raise it | Vendor documents and licences required | Notes |
|---|---|---|---|---|
| Roche Diagnostics | SIMULATED | FIXTURE_TESTED once we hold the host-interface spec of one named model | Host interface / LIS specification for the model and software version; a licence or enablement of the host-communication option on the instrument or middleware; written permission to keep spec-derived fixtures in a private repository | Families commonly use ASTM and HL7 through the instrument software or middleware; which one is per model. |
| Abbott | SIMULATED | as above | Interface specification for the model (and middleware, if the site uses one); the vendor's LIS-connectivity licence or service enablement | Often reached through vendor middleware rather than the analyzer directly. |
| Siemens Healthineers | SIMULATED | as above | Host/LIS interface manual for the model; connectivity licence; middleware documentation if used | Often reached through vendor middleware. |
| Sysmex | SIMULATED | as above | Host-interface specification for the model; the vendor's data-communication option; spec permission | Haematology models usually offer ASTM or HL7 host interfaces; per model. |
| Mindray | SIMULATED | as above | Host-interface (LIS) protocol document for the model; the LIS communication option; spec permission | Commonly HL7 over TCP; per model. |
| Beckman Coulter | SIMULATED | as above | LIS interface specification for the model; interface licence or enablement; middleware documentation if used | Per model. |
| bioMerieux | SIMULATED | as above | Interface specification for the instrument and its middleware; connectivity licence; microbiology result-structure document (organisms, antibiotics, interpretations: not covered by the generic OBX path) | Microbiology results are structured beyond plain numeric OBX; the generic path does not interpret them. |

### What "SIMULATED" covers today
The generic HL7 v2 (ORU^R01, ORM^O01) and ASTM E1394/E1381 behaviour implemented in the gateway and the Lab API parsers, exercised by `apps/gateway/src/simulator` and the tests: ORU, ORM, ASTM with QC, malformed, duplicate, unmatched specimen, wrong unit, wrong code, device outage, gateway outage and reconnect, replay, revocation, rotation, expiry. All fixtures are synthetic and not copies of any vendor message.

### Rules
1. Never write "compatible with", "certified for", "works with" or a logo for any manufacturer on the strength of this table.
2. A vendor specification is licensed material: store spec-derived fixtures only in the private repository, state the spec name and version in the fixture header, and keep the licence note next to it.
3. FIXTURE_TESTED is a statement about our tests, not about the instrument. Only a signed validation record from a real site can justify HARDWARE_VALIDATED, and only a person with owner or director rights can set it in the app.
4. A change of instrument firmware, host-interface option or middleware version resets the status to SIMULATED until the fixtures are re-checked.

### Needs physical devices or vendor material (not possible from this repository)
- Per model: the vendor interface specification, the licence or option that enables host communication, a bench or loan instrument or a vendor test harness.
- Real timing, framing quirks (ASTM retransmission, ENQ contention, MLLP keep-alive), character sets, timezone handling, and the behaviour of the instrument when the host NAKs or stays silent.
- Serial hardware: the real `serialport` package on the lab PC OS, USB adapters, flow control, cable pinouts.
- Instrument order download (worklist / host query) per vendor, which is not wired in the agent.

---

## Laboratory programme: hardware matrix

_Former file: `_docs/lab/LAB_HARDWARE_MATRIX.md`_

30 Nov 2026. Summary of `LAB_ENGINE.md` (the authority for status, rules and vendor-document needs) and `LAB_ENGINE.md`. **Only SIMULATED and FIXTURE_TESTED may appear in this document. No row is FIXTURE_TESTED today: no vendor interface specification is held. HARDWARE_VALIDATED: none. PROTOCOL_TESTED: none.** Nothing here says a product works, is compatible or certified.

### 1. By manufacturer
| Manufacturer | Status | Raise to FIXTURE_TESTED by |
|---|---|---|
| Roche Diagnostics | SIMULATED | licensed host-interface spec of one named model + permission to keep spec-derived fixtures privately |
| Abbott | SIMULATED | model interface spec (and middleware doc if used) + connectivity licence |
| Siemens Healthineers | SIMULATED | host/LIS manual + connectivity licence |
| Sysmex | SIMULATED | host-interface spec + data-communication option |
| Mindray | SIMULATED | LIS protocol document + LIS communication option |
| Beckman Coulter | SIMULATED | LIS interface spec + licence |
| bioMerieux | SIMULATED | interface spec + microbiology result-structure document (not covered by the generic path) |

### 2. By path (what the simulator and tests exercise)
| Path | Status | Scope |
|---|---|---|
| HL7 v2 over MLLP (ORU^R01, ORM^O01) | SIMULATED | own simulator and synthetic fixtures; cloud parser `parsers.ts` |
| ASTM E1381/E1394 over TCP (framed and raw) | SIMULATED | framing, checksum, retransmit, contention |
| Serial | SIMULATED | in-memory fake; real `serialport` never run |
| Watched folder | SIMULATED | |
| Order download to instruments | not wired | Q-record / HL7 QRY not answered |
| Microbiology structured results | not covered | |

Scenarios the simulator runs: ORU, ORM, ASTM with QC, malformed, duplicate, unmatched specimen, wrong unit, wrong code, device outage, gateway outage and reconnect, replay, revocation, rotation, expiry.

### 3. Cloud registry (`DeviceModel`, ADR-081)
Statuses SIMULATED (default), PROTOCOL_TESTED, HARDWARE_VALIDATED. Raising needs an evidence reference; HARDWARE_VALIDATED needs owner or director and the database refuses it without evidence, validator and date. The UI badge says exactly what was tested. Firmware, option or middleware change resets to SIMULATED.

### 4. Needs from outside
Per model: vendor spec, licence/option, a bench or loan instrument or vendor harness; real serial hardware; pilot lab PC (service wrapper, firewall, time sync, disk encryption); API follow-ups (enrol and worklist endpoints, signature verification); security review and penetration test (D-L11, NH-LB-010, NH-LB-053).

---

## Laboratory programme: AI agent roadmap (update)

_Former file: `_docs/lab/LAB_AI_ROADMAP.md`_

30 Nov 2026. Replaces the one-line AI row in the gap analysis (L-87) and backlog L-P1-8. Decision default D-L08 stands: **no model, no AI feature enabled**.

### 1. What exists (verified in `kiorly-lab/apps/api/src/modules/ai-assist/`)
| Capability | How it works | Guards |
|---|---|---|
| Test-term mapping suggestions | Deterministic token matching against the lab's own catalogue; returns SUGGESTIONS or NO_RELIABLE_MATCH; near ties never HIGH | label `AI_ASSIST_SUGGESTION`, `requiresHumanReview: true`; catalogue tests only |
| Delta and QC hints | Descriptive rules: large delta, QC shift (8 same-side points), QC trend (6 monotone), implausible value | label `AI_ASSIST_HINT`, `requiresHumanReview`; wording guard forbids diagnosis, treatment, "safe to release" language |
Two switches, both off by default: platform `AI_ASSIST_ENABLED` and the laboratory setting (`PUT /ai-assist/settings`, `settings.manage`). Read-only: the only write is the lab's own switch. Audit stores counts, never terms or values. A synthetic safety eval set (including prompt-injection strings and ambiguous terms) runs as unit tests. **It is not a model, so "AI" here is a label for rule-based assist.** No screen exists for it (it is not in `LAB_STAFF_SCREENS.md`).

Kiorex has an AI gateway; the wallet OCR flag (`kiorex.wallet_ocr`) is off and answers 503 `OCR_NOT_CONFIGURED`. OCR output would never be proof.

### 2. Principles for every future agent
1. Assist, never decide: no agent releases a result, changes an interval or QC rule, signs, cancels, orders a chargeable test, or contacts a patient about a result.
2. Human review flag and visible label on every output; audit counts not content.
3. Off by default at platform and lab level; no PHI to a model without founder approval of provider, region and data-processing terms (D-L08, counsel).
4. A safety eval set (hallucination, refusal, injection, outage, Arabic) must pass before a model-backed version is enabled; the existing set covers rules only.
5. Check device-software classification with a regulatory consultant before any result-interpretation feature.

### 3. Roadmap (none started unless stated)
| Stage | Agent | Depends on | Status |
|---|---|---|---|
| 0 | Mapping suggestions, delta/QC hints (deterministic) | | built, tested, no UI |
| 1 | Screens for stage 0 (suggestion review queue, hint panel on the validation screen) | UI work | not started |
| 2 | Catalogue mapping with LOINC candidates | LOINC licence and data import | not started |
| 3 | Unmatched-analyzer-result suggestion (propose specimen, human assigns) | stage 1 | not started |
| 4 | Plain-language result explanation draft for the clinician only, descriptive wording | D-L08 model decision, eval set, counsel | not started |
| 5 | Wallet OCR of uploaded reports, always UNVERIFIED | provider, eval set, `kiorex.wallet_ocr` | flag exists, no engine |
| 6 | Inventory and workload forecasting, predictive maintenance | data volume (P2) | not started |
| 7 | WhatsApp booking assistant | WhatsApp Business account, templates (D-L11) | not started; inbox is mock |

### 4. Needs
Founder: D-L08 (models, budget, local or cloud). Vendor: model provider. Professional: pathologist review of hint thresholds (the 8/6 point rules and delta limits are engineering placeholders). Counsel: data processing, classification.
