# Security / Privacy / Clinical AI control matrix (R07/R08/R09)

## Controls

| Control | Status | Evidence | External |
|---|---|---|---|
| Tenant + object authz on APIs | VERIFIED / PARTIAL | Module boundaries + RBAC tests | — |
| Consent recheck / purposes | PARTIAL | ConsentPolicyService; periods need counsel | Counsel |
| Cross-tenant denial tests | PARTIAL | Existing integration suites | Expand T06 |
| Media signed URLs | VERIFIED local | Upload modules | — |
| No PHI in growth analytics | PARTIAL | Contracted aggregates | Review |
| Secrets in SM refs | VERIFIED pattern | Infra docs | — |
| Clinical AI features | OFF | Flag catalogue | Clinical review |
| Admin AI only in scope | PARTIAL | Gated | — |
| AI eval bilingual suite | MISSING | Roadmap | Clinical safety |
| Incident notification SOP | DRAFT | Runbooks | Counsel |
| Patient data request runbook | PARTIAL | Compliance module | Counsel |
| Gate F restore | PARTIAL | Infra DEPLOY_LOG RTO ~37s cited | Full product Gate F |
| Gate G | EXTERNAL-BLOCKED | — | Counsel + founder |

## Clinical AI inventory (release boundary)

| Capability | Class | Flag / gate | Allowed now |
|---|---|---|---|
| Onboarding guidance | Administrative | various OFF | Build only |
| Note / letter draft | Clinician-assist | clinical AI OFF | No |
| Diagnosis / triage / prescribe | Regulated | OFF forever until review | No |
| Import AI field mapping | Admin assist | human review required | Dry-run only |

## Explicit non-claims

- No compliance certificate.
- No MDR/IVDR/CE claim.
- No production malware scanner verified on all hosts.
