# EMPI Target Architecture

**Status:** Design reconciled with existing ADR-097 / E10 / Health Passport  
**Date:** 2026-12-08

## Principles

1. **One identity engine** — `@kiorex/patient-identity` (pure library). Products persist; library decides.
2. **No shared clinical database** — EMPI holds identity attributes and mappings only.
3. **Standalone first** — local registration + local duplicate detection without central availability.
4. **Pairwise provider refs** — avoid broadcasting a single correlatable id to every org.
5. **Authorization separation** — match ≠ link ≠ clinical access ≠ insurance ≠ marketing.

## Layers

```
┌─────────────────────────────────────────────────────────────┐
│ Products (Clinic, Dental, Pharmacy, Lab, Radiology, Nurse) │
│  local Patient/MRN SoR · registration UI · clinical data   │
└───────────────────────────┬─────────────────────────────────┘
                            │ versioned APIs / events
┌───────────────────────────▼─────────────────────────────────┐
│ Kiorex Platform — Health Passport, grants, acquisition     │
│  PatientProfile / Dependant · kxpr_ · QR redeem · consent  │
└───────────────────────────┬─────────────────────────────────┘
                            │ imports
┌───────────────────────────▼─────────────────────────────────┐
│ @kiorex/patient-identity 0.2.0+ (E10)                       │
│  KUPID · matching · Arabic · blind index · tokens · modes  │
│  assurance · resolution gates · provider-link types          │
└─────────────────────────────────────────────────────────────┘
```

## Identity resolution pipeline (logical)

1. Validate / normalize (digits, Arabic, phone, country pack)  
2. Determine registration mode / completeness  
3. Local duplicate search (tenant-scoped)  
4. Authorization evaluation (may central match?)  
5. Candidate generation (blocking keys / blind indexes)  
6. Deterministic then probabilistic match  
7. Conflict detection  
8. Assurance / evidence  
9. Human review when required  
10. Linking authorization gate (`evaluateLinkingAuthorization`)  
11. Persist provider-patient link (not clinical merge)  
12. Audit + outbox events (minimal PII)

## What already exists (reuse)

| Capability | Location |
|------------|----------|
| Matcher + FHIR `$match` helpers | `matching.ts` |
| Arabic / transliteration | `arabic.ts` |
| EG NID format (not gov verify) | `countries.ts` |
| Blind index / mask | `blind-index.ts` |
| Completeness L1–L4 | `completeness.ts` |
| Passport / registration tokens | `tokens.ts` |
| Digital Health Passport QR | `kiorex-platform` passport module |
| Pairwise `kiorexPatientRef` | `passport-core.ts` |
| Clinic registration / kiosk / offline | `clinics-management` `patient-identity/` |
| Acquisition recipientBind | Final Closure Round 4 |

## What 0.2.0 adds

- Explicit **KUPID** generation and validation  
- **IA0–IA4** assurance assessment  
- **Resolution states** + hard linking gate (no clinical access)  
- Registration **modes A–G** + dental/nurse policies  
- Provider-link / merge / unlink **type contracts**

## Explicit non-goals

- Government NID verification APIs (until authorized)  
- Biometric mandatory registration  
- Auto-merge on phone / demographics  
- Central clinical record search
