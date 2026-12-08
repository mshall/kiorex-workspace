# Package and quotation architecture

**Implementation:** `platform/engines/surgical-package.ts` · FIXTURE_TESTED

## Operating models

MEDICAL_ONLY · COMPLETE_MEDICAL · DOMESTIC_ASSISTED · INTERNATIONAL_TRAVEL · ENTERPRISE_SPONSORED

## Publication path

DRAFT → INTERNAL_REVIEW → MEDICAL_APPROVED → COMMERCIAL_APPROVED → PUBLISHED → SUSPENDED / ARCHIVED

## Invariants

1. Clinically necessary components cannot be OPTIONAL / non-mandatory upgrades  
2. Issue quotation requires PUBLISHED template + medicalApprovalBy  
3. Critical unconfirmed medical components block issue  
4. Accept freezes lines; template revise bumps version without mutating accepted lines  
5. `platformRevenueEstimate` separates GMV from authorized platform fee  

## Multi-provider

Each component carries `responsibleProviderRef` and `settlementRecipientRef`. Allocation helper sums by recipient — posting remains Kiorly Pay / product ledgers.
