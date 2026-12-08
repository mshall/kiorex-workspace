# Provider-Local Identity Mapping

**Types:** `@kiorex/patient-identity` `provider-link.ts` (0.2.0)  
**Persistence:** each product database (never a shared clinical DB)

## Model

```
KUPID (master)
  └── ProviderPatientLink (status, assurance, scoped ref)
        └── localPatientId / MRN / aliases / external ids  (product SoR)
```

## Statuses

`UNLINKED` | `PROVISIONAL` | `PENDING_VERIFICATION` | `LINKED` | `SUSPENDED` | `REVOKED` | `MERGED_AWAY`

## Rules

1. Local MRNs stay organization-owned and need not match across orgs.  
2. One local patient must not have two conflicting **active** master links.  
3. One master may map to many local records (one per org/product).  
4. Merge preserves historical local refs (`IdentityMergeRecord.preservedLocalRefs`).  
5. Unlink suspends access first; does not rewrite signed clinical notes.  
6. Prefer exposing `kxpr_` / `kxpl_` to providers; keep raw KUPID internal.

## Clinic today

Local `Patient.id` / `mrn` are authoritative inside the tenant. Passport redeem stores a separate provider reference column (not the clinical external id). Match API never auto-links.
