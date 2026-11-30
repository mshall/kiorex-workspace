# Capability ownership matrix (Layer 3): single authoritative implementation

Date 30 Nov 2026. "Authoritative today" is what I verified in code or docs (path); "NV" means documented but not read in code by me. Duplication column is what exists beyond the authority. Nothing is consolidated by this document; consolidation items are in `_docs/radiology/RAD_BACKLOG.md` section 4 and ADR-096 (G-01 to G-08). Duplicate counts are re-measured by `node platform/kpi/baseline.ts`.

| Capability | Authoritative today | Duplication or gap | Direction |
|---|---|---|---|
| Identity and access | Kiorex Passport (`kiorex-account`, OIDC); per-product RBAC and scope-of-practice (Clinic ADR-029) | Per-product auth modules (Lab 1228 and Pharmacy 1272 non-test lines) | Keep Passport authority; share authorization helper later |
| Organization and tenant | Per-product tenant models; `Organization.edition` (Clinic) | No group, no department; Branch only in Pharmacy | Extend: department and group as attributes of an organization (R-P0-2) |
| Patient | Per-product patient registries; Passport patient identity; `kiorex-patient-identity` (shared matching and onboarding library, Patient Identity session) | Separate registries per product by design | Keep separate stores; shared matching contract and opaque `patientKey`; integrated departments use the host registry |
| Referral | eRx pattern in Clinic; Lab report verification v2 (ADR-064) | Pattern repeated per product | One contract family in `kiorex-contracts`; shared verify host (Lab D-L03) |
| Order | Clinic `ClinicalOrder`; Lab orders; Pharmacy prescriptions | Three order shapes | Generic order reference only; domain keeps its own order |
| Booking and resources | Clinic appointments (ADR-005); Kiorex holds | Lab reception appointments; radiology slot rules new | Reuse Clinic/Kiorex contracts; no fourth scheduler (R-P0-4) |
| Inventory | Pharmacy and Lab inventory modules | Two implementations | Candidate to consolidate (A-P1-3), not now |
| Equipment | Lab quality and analyzers; radiology availability rules new | Lab only | Shared equipment contract (A-P1-3) |
| Pay | Kiorex Pay (`kiorex-platform/apps/api/src/pay`, `@kiorex/pay-contract`) | **G-01 (ADR-096, measured 30 Nov):** Paymob and Fawry vendor adapters (intention or checkout, webhook HMAC, refund) in 4 repos, 329 non-test lines. `kiorly-lab` and `kiorly-pharmacy` `providers/vendors/{paymob,fawry}.ts` are byte-identical. Clinic also has its own gateway channel config for front-desk payments | Single authority stays Pay. **Step 1 done 30 Nov:** Lab and Pharmacy import `@kiorex/pay-contract/psp-vendors` 0.2.0. Step 2: move Clinic and Kiorex onto it (adapter work, both deployed). Messaging vendors go to the Notification engine (G-01b) |
| Billing and finance | Per-product invoices (Clinic billing, Lab business module) | Per product | Keep; export only (ADR-011) |
| Insurance | None | Gap | Port defined (Radiology `InsuranceEngine`), build Phase 1 |
| Notifications | KX-24 adapters (Kiorex, Clinic messaging) | Per-product senders (NV) | Keep adapters; shared template contract |
| Documents and consent | Per-product documents and consent models; KX-25 retention | Per product (NV) | Keep; shared retention policy contract |
| Marketplace integration | `kiorex-platform` modules (pharmacy, lab, channels, partners) plus per-product integration modules (Lab 822 non-test lines) | Per-product connect wizard and front door | KVF marketplace decision plus one contract shape (A-P1-2) |
| Subscription and entitlement | Per-product `kernel-adapter` (Lab 180, Pharmacy 234) | Per product | Keep; KVF reads entitlement keys via manifest |
| Analytics | Per-product analytics modules; growth definitions KX-32 | Per product | Keep; shared KPI definition doc |
| AI orchestration | Per-product AI gateway pattern (KX-11); Kiorex gateway | Per product | Keep; flags and manifest rule force DISABLED for clinical AI |
| Audit and compliance | Per-product audit (Lab 80, Pharmacy 76 lines) | Per product | Keep; shared audit event shape later |
| Prescription verification | `kiorex-erx-core` (own repo, founder decision 30 Nov) | Clinic issues; Pharmacy verifies | Keep one verifier; Dental and future verticals issue through the same lifecycle |
