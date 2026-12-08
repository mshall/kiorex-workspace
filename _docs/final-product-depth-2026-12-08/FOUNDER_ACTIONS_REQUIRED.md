# Founder Actions Required — Final Product Depth

**Date:** 2026-12-08  
**Rule:** Engineering continues behind OFF flags; items below need human/founder decisions or external accounts. Do not mark complete from synthetic tests alone.

## Blocking commercial / pilot enablement

| ID | Action | Blocks |
|---|---|---|
| FA-FPD-01 | Authorize any launch-locked flag ON (per org / market) | All live features |
| FA-FPD-02 | Gate D: PSP sandboxes (Paymob/Fawry/Kashier), fees, counsel funds-flow | Live Pay |
| FA-FPD-03 | Gate F: approve measured RTO/RPO and alert recipients | Reliability claims |
| FA-FPD-04 | Gate G: clinical / regulatory sign-offs | Clinical claims |
| FA-FPD-05 | Data residency path + PDPC / cross-border approval for EG production PHI | Unrestricted EG launch |
| FA-FPD-06 | Counsel review before patient acquisition invites ON | ADR-110 live invites |
| FA-FPD-07 | Insurance partner sandbox credentials + commercial confirmation (Curacel coverage in EG UNVERIFIED) | Electronic insurance |
| FA-FPD-08 | Messaging provider production accounts (Meta WhatsApp templates, etc.) | Live MessagingHub send |
| FA-FPD-09 | Surgical Care SF-01…08 (clinical governance, partners, travel) | Surgical pilots |
| FA-FPD-10 | Authorize 18-provider pilot recruitment + commercial terms | Real pilot activation |
| FA-FPD-11 | Human usability participants (role scripts ready in later Wave 3 pack) | Human UX validation |
| FA-FPD-12 | Dr Ahmed Shall per-org gates for CM / Nurse / Physio features | Live Clinic feature expansion |
| FA-FPD-13 | App store accounts + real-device test fleet | Mobile L4/L5 |
| FA-FPD-14 | Device lab access (analyzers, modalities) for REAL_DEVICE_VERIFIED | FD08 certification |

## Non-blocking but needed for score quality

| ID | Action |
|---|---|
| FA-FPD-15 | Confirm FPD absorbs WC v2 as depth input (no competing scorecards) |
| FA-FPD-16 | Confirm Wave 1 may implement G-P0-01/02/03 + automation catalogue without separate prompts |
| FA-FPD-17 | Decide whether Clinic Deploy (no `[skip ci]`) is allowed for FPD engineering drops |

## Already decided (do not re-ask)

- No tax-authority integration.  
- Shared-first engines/KVF.  
- Marketplace optional; products standalone.  
- CM01–CM41 approved behind OFF flags.  
- CI ownership = GitHub Actions (no laptop CI tax).  
- Surgical eng freeze / enablement NO-GO until SF gates.  
- Insurance manual CONDITIONAL GO; electronic NO-GO.
