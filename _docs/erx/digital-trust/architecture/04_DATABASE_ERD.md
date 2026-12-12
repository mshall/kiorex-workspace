# Database ERD

Date 12 Dec 2026. Each product owns its own database; there is no cross-database foreign key (links are opaque references and event ids). Column lists are the ones that matter for prescriptions, taken from the Prisma schemas and WP2/WP3 hand-over notes; read the schema for the full list. Migrations are additive.

## Clinic (`clinics-management`, Postgres)

```mermaid
erDiagram
  Encounter ||--o{ PrescriptionSnapshot : "version chain"
  PrescriptionSnapshot ||--o| PrescriptionSnapshot : "previousSnapshotId"
  PrescriptionSnapshot ||--o{ PrescriptionVerificationToken : "QR tokens"
  PrescriptionSnapshot ||--o{ RxSigningSession : "BUILT OFF"
  Encounter ||--o{ EncounterMedication : "lines"
  User ||--o{ DoctorSigningEnrolment : "BUILT OFF"
  DoctorSigningEnrolment ||--o{ RxSigningSession : "doctor"
  Encounter ||--o{ ClinicalAlertEvent : "BUILT OFF"
  ClinicalAlertEvent ||--o| ClinicalOverride : "physician only"
  DrugProduct ||--o{ EncounterMedication : "catalogue"
  DrugDatasetVersion ||--o{ DrugProduct : "provenance"
  PrescriptionSnapshot {
    string id
    string tenantId
    int version
    string canonicalJson
    string digestSha256
    enum status "ISSUED SUPERSEDED CANCELLED REVOKED"
    datetime issuedAt
    datetime revokedAt "nullable, WP2"
    string revokeReasonCode "nullable, WP2"
    string replacesRxId "nullable, WP2"
    string replacedByRxId "nullable, WP2"
  }
  PrescriptionVerificationToken {
    string tokenHash "unique"
    datetime expiresAt
    datetime revokedAt
    int viewCount
  }
  RxSigningSession {
    string nonce "unique, replay guard"
    string documentSha256 "64 hex check"
    string state
    datetime confirmedAt "required when CONFIRMED"
    string providerTransactionId "required when CONFIRMED"
    json evidence "required when CONFIRMED"
  }
  DoctorSigningEnrolment {
    string providerId
    string certificateRef
    string state
  }
  ClinicalAlertEvent {
    string severity
    string origin "CLINICAL or REGULATORY"
    string outcome "includes UNKNOWN"
  }
  DrugProduct {
    string medicationClass "nullable, WP3"
    datetime recalledAt "nullable"
    datetime withdrawnAt "nullable"
  }
```

Constraints worth knowing: `RxSigningSession` has a CHECK that CONFIRMED needs `confirmedAt`, `providerTransactionId` and `evidence`, and a CHECK that hashes are 64 hex characters. Digital-trust fields (signature id, certificate reference, provider, validation result, policy version) are a separate `RxV2TrustEnvelope` in erx-core because they are produced by signing and cannot live inside the signed content. The signature record itself (detached JWS, key id, level, retention) is described in `../ERX_SIGNING_RUNBOOK.md`.

## Pharmacy (`kiorly-pharmacy`, Postgres)

```mermaid
erDiagram
  Prescription ||--|{ PrescriptionLine : "lines, qtyDispensed"
  Prescription ||--o{ Dispensing : "dispenses"
  Prescription ||--o{ RxRefill : "refills"
  Prescription }o--o| Prescriber : "directory"
  Prescription ||--o{ RxTransfer : "in and out"
  Prescription {
    string id
    string orgId
    string branchId
    enum source
    enum status "legacy RxStatus"
    string sourceEventId "idempotency"
    string sourceRxRef "opaque ref"
    string consentTokenHash "never the raw token"
    enum erxSigStatus "WP-signing"
    enum erxTrustLevel
  }
```

The Pharmacy `RxStatus` is not yet mapped onto the 15 states (WP5, PLANNED). The dispensing entitlement ledger table does not exist yet.

## Platform (`kiorex-platform`)

Holds `SharedRecord` (kind PRESCRIPTION) in the patient vault, a stateless HMAC token for `rx/verify`, and pharmacy order tables. No prescription content tables are added by this programme so far. The verification gateway bounded context (WP4) and the entitlement ledger (WP5) will add tables in a later PR; they are PLANNED and not drawn here.

## Digital trust engine (no database)

The engine in `platform/engines/digital-trust-*.ts` is pure TypeScript with no storage. Provider lifecycle, session history and routing decisions are returned as values; persistence is the consuming product's job (Clinic tables above). Policy documents are likewise values with maker-checker history; where they are stored is NEEDS_HUMAN (Platform control plane, not yet built).
