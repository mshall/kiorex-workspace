# Feature / Differentiation traceability (Wave A freeze)

Baseline: code + `_docs/LLM_HANDOFF.md` + ADR-110 gap analysis + prior audits.  
Decision codes: RETAIN · FIX · COMPLETE · INTEGRATE · BUILD · GATE · DEFER · BLOCKED

## Launch Differentiation Pack D01–D28

| ID | Pri | Decision | Maturity | Evidence / path | Next |
|---|---|---|---|---|---|
| D01 Instant sandbox | P1 | COMPLETE/RETAIN | L3 PARTIAL | Provider Connect + demo seeds per vertical; OB-* flags OFF | Measure time-to-value; unify “demo→real” conversion UX |
| D02 Migration Assurance | P0 | COMPLETE | L3 | Clinic/Pharmacy CSV import + dry-run patterns; OB docs | Per-vertical template pack + roundtrip E25 |
| D03 Direct storefront/widget | P1 | RETAIN/FIX | L3 | Growth provider links; public pages | Embed widget freshness + direct attribution tests |
| D04 Patient activation first value | P0 | **COMPLETE (gated)** | L3 FIXTURE_TESTED | Engine 0.16 claim mint/verify; Kiorex `/activate/:token` + API; flags OFF | Invite mint from Clinic + MessagingHub still MISSING |
| D05 Revenue recovery | P1 | RETAIN | L3 | Waitlist, reminders, booking holds | Concurrency E12 + ROI labels |
| D06 Closed-loop care journey | P1 | INTEGRATE | L3–L4 | XP harness 222/222 LOCAL_E2E_TESTED (2 Dec) | Keep flags OFF until VE-WC |
| D07 Trust & provenance | P0 | RETAIN/FIX | L2–L3 | Consent events, Health Passport | Patient-facing provenance center UX |
| D08 Affordable discovery | P1 | RETAIN | L3 | CDO specialty chips DEPLOYED kx-test | Quote/availability parity tests |
| D09 Resolution desk | P1 | BUILD/DEFER | L1 | Partial support paths | Spec + backlog unless P0 blocker |
| D10 Provider success cockpit | P1 | RETAIN | L3 | OB-36 provider success FIXTURE_TESTED OFF | Wire dashboards |
| D11 AI receptionist | P1 | GATE | L2 | Hub + AI flags OFF; safety P0 | Sandbox only; adversarial suite |
| D12 Local-first continuity | P0 | RETAIN/FIX | L3 | Standalone verticals; outbox | Fault injection E22 Gate F |
| D13 Open integration kit | P1 | RETAIN | L3 | Contracts OpenAPI + HMAC | Partner sandbox pack |
| D14 Exit & portable data | P0 | RETAIN/FIX | L2–L3 | Exports exist per product | Roundtrip E25 + grace entitlement |
| D15 Inventory intelligence | P1 | RETAIN | L3 | Pharmacy FEFO/stock | Predictions labeled |
| D16 Country pack EG | P0/P1 | RETAIN | L4 | Market packs EG | Keep ADR-011 |
| D17 Product economics | P0/P1 | RETAIN | L3 | Pay control plane; Gate D OPEN | PSP sandbox BLOCKED external |
| D18 Trust-based growth | P1 | RETAIN | L3 | Reviews/reliability ADR-108 | Counsel on reliability flag |
| D19 Family care | P1 | RETAIN | L3 | Family grant-verify | Revocation E26 |
| D20 Support-ready | P1 | BUILD | L1–L2 | Partial diagnostics | Redacted issue reporter |
| D21–D28 | P2 | DEFER | — | Design seams only | After pilot |

## WS05 / ADR-110 patient marketplace acquisition (P0)

| State | Status |
|---|---|
| LOCAL_ONLY care without Kiorex | RETAIN — Clinic/Pharmacy/Lab/Rad/Dental local create |
| INVITE_ELIGIBLE evaluate | BUILT — `@kiorex/engines` `patientMarketplaceAcquisition` 0.15 + Clinic adapter OFF |
| INVITED / claim token / landing | **PARTIAL** — claim mint (Clinic quiet) + Kiorex landing BUILT (flags OFF); durable invite row + MessagingHub send MISSING |
| Auto Kiorex account on registration | **FORBIDDEN** — never |
| MessagingHub for invites | NOT INTEGRATED — GATE until ADR-101 product path |
| Live invites | BLOCKED — founder + counsel |

## WS03 engines (summary)

Full matrix: `platform/traceability/engine-readiness-matrix.json` + `_docs/phase0/FINAL_ENGINE_SCORES.md` (re-baseline required; historic mean ~69.9, 21/50 test-backed).  
Release-required engines for pilot scope must be ≥L4 or explicitly excluded. **Action:** regenerate adoption map after Wave A; do not invent new engines.

## WS14 constraints (read, not rewritten)

- Tenant isolation mandatory; BOLA tests in xp-security.
- ADR-011 no tax authority.
- Providers MOCK by default.
- Data residency Egypt gate: do not flip Cairo/prod without sign-off.

## Freeze rule

No new P1 scope outside this matrix without founder addendum. P0 blockers must CLOSE or BLOCK the relevant vertical GO.
