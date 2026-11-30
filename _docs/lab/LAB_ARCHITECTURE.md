# Laboratory programme: architecture diagrams

30 Nov 2026. Section 48 documentation set. Drawn from what is in code and the ADRs (064, 065, 080 to 092); nothing here is deployed. Companion: `LAB_OWNERSHIP_AUTHORITY.md` (who owns which record), `LAB_REGULATORY_ARCHITECTURE.md`. Mermaid renders in GitHub and most editors.

## 1. Products and channels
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

## 2. Electronic lab order to released result (connected, scenarios B/C/H/I)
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
  K-->>C: results to ordering doctor; wallet for patient
  L-->>K: LabCriticalEscalated
  C-->>L: LabCriticalAcknowledged (via Kiorex)
  L-->>K: LabReportRevoked (if ever)
```

## 3. Inside the Lab: result to released report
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

## 4. Gateway data path (ADR-081, ADR-091)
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

## 5. Report verification (ADR-064)
```mermaid
flowchart LR
  QR[QR / typed code on the PDF] --> PV[Public verify, throttled, uniform 404]
  PV --> ST{status}
  ST --> V1[VALID] & V2[SUPERSEDED] & V3[REVOKED] & V4[INTEGRITY_FAILED]
  DOC[Holder's PDF] -->|SHA-256 in browser, never uploaded| PV
```
Shows: lab name, version, signed time, assurance level, `notALegalSignature`. Never patient data, never the hash.

## 6. Lab Network (ADR-089) and facility verification (ADR-087)
```mermaid
flowchart LR
  A[Sending lab] -- invite code --> B[Partner lab]
  B -- offer --> Q[Frozen quote] --> RF[Referral order + consent + specimens]
  RF --> RC[Receipt by global specimen id] --> RS[Results back: read-only, performing lab named]
  RS --> INV[B2B invoice] --> PAY[Payer records payment; issuer confirms] --> DSP[Disputes]
  F[Lab submits licence + evidence] --> R1[Ops reviewer 1 proposes] --> R2[Different reviewer confirms] --> VER[VERIFIED]
```
No payment rail exists; verified/accredited labels appear only after two platform reviewers.
