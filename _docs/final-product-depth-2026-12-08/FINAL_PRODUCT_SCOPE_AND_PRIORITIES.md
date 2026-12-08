# Final Product Scope and Priorities

**Programme:** Final Product Depth v1.0  
**Date:** 2026-12-08  
**Market focus:** Egypt first (live market); UAE + Saudi next (adapters scaffold); GCC/MENA/Europe later.  
**Enablement posture:** Engineering deepen + qualify; **global enablement NO-GO** until external gates + founder authorization.

## In scope (approved product boundaries)

### Kiorex (patient)

Marketplace discovery/booking, Health Passport, family healthcare (consent-gated), patient identity linking, insurance-aware discovery (manual/mock until partners), payments orchestration client, expense views, connected journeys, administrative AI navigator (non-clinical), surgical care **UI/API behind OFF flags**.

### Kiorly (providers) — independent standalone + optional connected

1. Clinic (+ Nurse edition + Physio pack)  
2. Dental  
3. Pharmacy  
4. Laboratory  
5. Radiology  
6. Nurse / home healthcare (Clinic edition, not a separate repo)

### Shared

50 logical engines, KVF, Kiorly Pay, Insurance/RCM (E34), FI/BI/Action Center/AI Advisor scaffolds, MessagingHub, onboarding, acquisition, identity/consent, OCC, entitlements, country packs, security/infra.

## Explicitly out of scope for this programme

- New major product category beyond founder-approved Surgical Care (already eng-closed).  
- Tax-authority filing (ETA/ZATCA/FTA) — forever unsupported by decision.  
- Live payments, live messaging, live electronic insurance, live travel booking without separate authorization.  
- Weakening clinical safety, financial integrity, tenant isolation, or residency gates.  
- Rewriting products into a shared database or microservices sprawl.

## Priority rules

| Priority | Meaning | This programme |
|---|---|---|
| **P0** | Safe operation, financial integrity, data integrity, core journeys, credible release qualification | Complete if safely executable; else explicit disposition |
| **P1** | Material UX, acquisition, retention, ops productivity, competitiveness | Complete if safely executable |
| **P2** | Speculative / needs commercial validation | Document only; do not expand scope |

## Wave 1 P0 backlog (safely executable engineering — provisional)

Drawn from handoff gaps + FD depth without colliding insurance/surgical ownership:

| ID | Requirement | Status seed | Owner path |
|---|---|---|---|
| G-P0-01 | Lab report corrections propagate to Clinic | PARTIAL / DISCONNECTED | Lab emit + Clinic consumer + contracts event |
| G-P0-02 | `PatientConsentRevoked` emission + propagation | MISSING / PARTIAL | Consent owner + event registry |
| G-P0-03 | Clinic `WAITLIST_OFFER` Kiorex handler | DISCONNECTED | platform webhooks |
| FD04-CAT | Machine-readable automation catalogue | MISSING → Wave 1 | this folder + engines hooks |
| FD05-UI | FI Control Center wiring behind OFF flags | SHALLOW (engines 0.18.0 only) | verticals + platform |
| FD01-HOME | Unified patient home depth | PARTIAL | kiorex-platform patient UX |
| FD03-ID | Identity binding / recipientBind residual verification | IMPLEMENTED_UNVERIFIED → verify | platform + Clinic Round 4 |
| FD08-REG | Device + integration qualification registries | MISSING machine files | this folder + Lab/Rad adapters |

## Release-critical workflow bar (qualification target — not claimed achieved)

- Each vertical: release-critical workflows at **L4** within approved enabled scope.  
- Verified weighted maturity target **≥90/100** within approved release scope (hypothesis; Wave 3 measures).  
- Zero unresolved critical security / patient safety / data / financial integrity defects in **enabled** scope.  
- Critical skipped tests are not release evidence.

## Pilot structure (recruitment targets — not signed customers)

18 founding partners: 3× Clinic, Dental, Pharmacy, Lab, Radiology, Nurse — plus separate Surgical Care pilot. Synthetic 18-provider rehearsal before any real activation.

## Founder-only gates (stop)

Production credentials, domains, store accounts, PSP onboarding, KMS/signing, real-money modes, counsel/clinical sign-offs, marking launch gates satisfied, Dr Ahmed per-org flag enablement, Passport MFA, prices/legal wording, environment promotion, Huawei binding, residency path production flip.
