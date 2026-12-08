# Surgical procedure catalogue guide

**Rules:** `platform/engines/surgical-catalogue.ts`  
**Persistence:** `SurgicalProcedure` (kiorex-platform)

## Publication

1. Draft with EN+AR names and patient-friendly descriptions  
2. Clinical review (`clinicalReviewBy` / `clinicalReviewedAt`)  
3. Market category approval (`categoryApprovedByMarket[market]=true`) — **required** for HIGH/RESTRICTED  
4. Publish → discoverable only when `PUBLISHED` and market listed  

## Do not

- Auto-enable complex procedures for commercial appeal  
- Invent universal recovery periods or travel-clearance rules  
- Rank by commission / sponsorship revenue  
