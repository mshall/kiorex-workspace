# Surgical Care — target architecture

**Status:** BUILT (Wave 1 foundation) · Enablement **NO-GO**

## Boundaries

| In scope | Out of scope |
|----------|--------------|
| Marketplace discovery, cases, packages, quotations | Full HIS / OR clinical information system |
| Journey orchestration + MANUAL travel | Unlicensed travel agency / EMS |
| Partner portals (thin) | Autonomous diagnosis / triage / surgery approval |
| Pay + insurance **integration** | Second ledger or insurance company |

## Logical components (not microservices)

1. **Surgical Marketplace** — catalogue, search, comparison (no commission-only ranking)
2. **Surgical Case Management** — intake, coordinator, assessment refs
3. **Package & Quotation** — templates, immutable accepted versions
4. **Journey Orchestration** — derived status + domain state machines
5. **Medical Travel Gateway** — MANUAL → … → production (gated)
6. **Surgical Financial Ops** — allocation views over Kiorly Pay
7. **Ops Control Center** — queues, exceptions, credentials (extend existing ops)

## Persistence

- **Kiorex DB:** `SurgicalProcedure`, `SurgicalCase`, `SurgicalPackageTemplate`, `SurgicalQuotation`, `SurgicalTravelReservation`
- **Clinic DB:** `Operation` remains local surgical SoR
- No shared cross-product database

## Safety invariants (enforced in engines 0.19.0)

1. Payment success ≠ medical readiness  
2. Quotation acceptance ≠ clinical consent  
3. AI cannot approve surgery / travel fitness  
4. Expired credentials / missing facility privileges block confirmation  
5. Ordinary hotels ≠ medically supported recovery without qualification  
6. Ordinary transport ≠ clinically required medical transport  
7. Hotels/ordinary transport denied clinical document classes  
8. Accepted quotations frozen across template revisions  
9. GMV ≠ platform revenue  

## Flags

- `kiorex.surgical_care` Launch-locked OFF  
- `kiorex.surgical_travel` Launch-locked OFF (depends on surgical_care)
