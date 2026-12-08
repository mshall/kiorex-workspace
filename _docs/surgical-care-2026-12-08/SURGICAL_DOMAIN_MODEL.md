# Surgical domain model

**Persistence owner:** kiorex-platform  
**Pure rules:** `@kiorex/engines` 0.19.0

## Aggregates

| Aggregate | Key fields | Notes |
|-----------|------------|-------|
| SurgicalProcedure | procedureId, specialty, i18n names, complexity, marketsEnabled, categoryApprovedByMarket, publicationStatus | Clinical review required before publish |
| SurgicalCase | journeyStatus, domainStates JSON, clinicalConsentRecorded, medicalReadiness, intakeJson | Orchestration only |
| SurgicalPackageTemplate | templateId+version, componentsJson, immutable when published | Version bump on revise |
| SurgicalQuotation | frozen lines snapshot, templateVersion, medicalApprovalBy | Accepted ≠ clinical consent |
| SurgicalTravelReservation | kind, mode=MANUAL default, payloadJson | No invented partner APIs |

## Relationships

- Case → optional procedureId (catalogue)
- Case → many quotations (one ACCEPTED frozen)
- Case → many travel reservations
- Clinic `Operation` linked later via externalReference (not in Wave 1 migration)

## Actors / authorization (product to enforce)

Patient/guardian · Coordinator · Clinician · Facility ops · Travel ops · Finance ops · Marketplace admin  

Travel ops must not receive full clinical history by default.
