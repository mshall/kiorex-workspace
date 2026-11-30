# ADR-096: Live-product KVF manifests, workspace fitness functions and KPI baseline

**Status: Proposed (30 Nov 2026).** Builds on ADR-070 (KVF), ADR-074 (three-layer model), ADR-023/024/025 (flags). Founder signature needed before items marked FD-R09 below.

## Context
ADR-074 enforced the three-layer rules only inside `kiorly-radiology`. Clinic, Lab and Pharmacy had no KVF manifest, and no check spanned the product repos. Adopting KVF inside the live products needs FD-R09, because it touches deployed code. Discovery also found two incompatible flag naming schemes: KVF used `<id>.enabled` and `<id>.marketplace`, while the control-plane catalogue (`kiorex-contracts/flags/catalogue.json`, ADR-023) uses `lab.module`, `lab.kiorex_bookings`, `clinic.kiorex_listing` and so on.

## Decision
1. **KVF 1.1.0 is additive** (`kiorly-radiology` `18cccc3`). `flagBindings` points the framework roles at existing catalogue keys. `enabled: null` lets a base product (Clinic) have no master switch, and is allowed only for BETA and GA. UPPER_SNAKE event names are accepted for live verticals' existing events, and per-feature AI flags (`<id>.ai_<feature>`) are allowed. The defaults are unchanged.
2. **A workspace vertical registry** lives in `kiorex-v2/platform/registry`. Clinic, Pharmacy and Lab manifests are written there, and Radiology and the reference vertical are imported. Their permissions, flags and events are *read from product sources* (`facts.ts`), never copied by hand. Product behaviour is unchanged. The manifests move into their product repos once FD-R09 is signed.
3. **Workspace fitness functions** (`platform/test/fitness.test.ts`) statically check every product repo:
   - No product imports another product's source.
   - Cross-product imports are limited to published contract and kernel packages.
   - No product names another product's database, and each `.env.example` points at the product's own database.
   - `@aws-sdk` appears only in `src/platform/adapters`.
   - No tax-authority code and no clinical AI switched on by default.
   - Tenant-isolation and authorization tests exist.
   - Every vertical has a manifest.
   - ADR numbers are unique.
   - `@kiorex/contracts` is pinned to major 1.

   The checks were mutation-tested on 30 Nov 2026: a temporary probe file broke six rules and all six failed.
4. **Known violations are listed by name, not hidden.** Each one carries a gap id, so a new violation fails while the existing ones stay visible.
5. **The KPI baseline** (`platform/kpi/baseline.ts`) prints only measured values and lists the unmeasured KPIs by name.
6. **A-P0-3b (added the same day):** a contract compatibility gate against the previous release tag (`platform/test/contracts-compat.test.ts`), and an import-cycle ratchet per product.
7. **CI:** `.github/workflows/architecture.yml` runs `platform` tests on every workspace push and nightly, against fresh clones of the product repos. It deploys nothing.

## Gaps recorded (G-xx)
- **G-01 Payment provider duplication (highest). Step 1 done 30 Nov:** `@kiorex/pay-contract` 0.2.0 `./psp-vendors`, consumed by Lab (`d6b1cd9`) and Pharmacy (`3e6ed48`), with unit tests unchanged and green. **Open:** Clinic and Kiorex adapters (step 2), and messaging vendors (G-01b). As found: Paymob and Fawry vendor adapters existed in four repos, and Lab and Pharmacy held byte-identical copies of `providers/vendors/{paymob,fawry}.ts`.
- **G-02 Repeated platform plumbing:**
  - Flag snapshot client: 3 copies, 719 lines.
  - Outbox: 4 copies, 543 lines.
  - Audit: 3 copies, 379 lines.
  - Subscription kernel adapter: 2 copies, 346 lines.

  Direction: shared vendored packages, introduced one at a time behind each product's own tests (R-P1-9).
- **G-03 Shared-engine flags filed under Clinic:** `whatsapp_reminders`, `instapay`, `fawry`, `card_payments`, `ai_assistant` and `growth.*` belong to the Notification, Pay, AI and Growth engines but are catalogued under `kiorly-clinic`. Direction: re-home them additively in the catalogue (contracts minor version).
- **G-04 Clinic authorizes by role (`@Roles`) only:** it has no fine-grained permission catalogue like Lab and Pharmacy. Its manifest therefore has one permission per tenant role. Direction: introduce a permission catalogue in Clinic behind its tests.
- **G-05 Lab and Pharmacy master flags are not launch-locked:** `lab.module` and `pharmacy.module` default ON in the catalogue, as ADR-023 says capabilities should. They are gated only by entitlement, and both products are undeployed. The manifests keep them OFF because those products are BUILD. Founder decision on whether to launch-lock them before first deploy.
- **G-06 Manifests carry no navigation, dashboard widgets or config schemas** for the live products. The staff app and the web front ends still hard-code navigation (A-P1-5).
- **G-07 (fixed 30 Nov, `kiorly-radiology` `a05d3c4`) Radiology event name mismatch:** the engine emitted `CriticalFindingEscalated`, but the published contract is `RadiologyCriticalFindingEscalated`. Fixed by emitting the contract name with its required `escalatedAt`, so no relay is needed.
- **G-08 Entitlement keys in manifests are not yet in the subscription kernel:** `clinic.access`, `lab.access` and `pharmacy.access` are framework keys, and the kernel uses plan codes.

## Alternatives rejected
- **Writing manifests directly into Clinic, Lab and Pharmacy now:** touches deployed code without FD-R09, and other sessions are editing the same files.
- **Renaming catalogue flags to KVF names:** a breaking change for live flag values and the ops console.
- **A runtime registry service:** a bottleneck that breaks brief 5.6. The registry is a library and a test.

## Consequences
Every Phase 0 vertical now passes the same four-mode conformance suite, 67 checks each. Drift between a product and its manifest fails CI. The consolidation work is evidence-based and ordered (G-01 first). The registry, checks and KPI script change no product code. The only product changes are G-01 step 1 (Lab and Pharmacy import the shared vendor formats, behaviour unchanged) and the G-07 fix in Radiology, which is undeployed.
