# Provider onboarding — exception scenario catalogue (OB-33)

Status: **CATALOGUED** — 5 Dec 2026. Playwright joint Modes A–D × verticals coverage is still **OPEN**; this file is the exception matrix the e2e suite must hit. Labels: COVERED (existing private-stack / unit / int), PARTIAL, MISSING.

Evidence labels only. Fixtures are never production approval. Flags stay OFF unless gated.

## Modes (reference)

| Mode | Meaning | Composition smoke |
|---|---|---|
| A | Standalone Kiorly product (no marketplace) | `onboarding-e2e-smoke.unit.spec.ts` Mode A CLINIC |
| B | Kiorex Connect / marketplace partner | Mode B/C loop over `CONN_KINDS` |
| C | Assisted / ops-driven partner path | Same policy gates as B; ops Playwright `provider-ops-real` |
| D | Enterprise multi-vertical / roster | Mode D unit + `provider-ops-real` enterprise roster |

## Exception catalogue (~30)

| ID | Scenario | Expected behaviour | Coverage today |
|---|---|---|---|
| EX-01 | Blurry / unreadable licence scan | Doc-intel REPLACE / decisionRequired; no auto-verify | COVERED unit (`lic#blur`) |
| EX-02 | Tampered document bytes / malware path | Malware refuse before OCR; fixture fence in non-prod | PARTIAL (port exists; joint e2e MISSING) |
| EX-03 | Field mismatch (KYC name ≠ licence name) | Risk signal + human gate; not straight-through | PARTIAL (engine); joint MISSING |
| EX-04 | Duplicate national ID / licence blind-index hit | HIGH_RISK / SANCTIONS-style block reason | PARTIAL (engine); joint MISSING |
| EX-05 | Sanctions / PEP hit | SANCTIONS_HIT BLOCK (not collapsed to HIGH_RISK) | COVERED engine unit |
| EX-06 | Credential expires mid-review | Task reopens; listing never auto-reactivates | MISSING joint (OB-18 consume) |
| EX-07 | Rejected then resubmitted | Correction loop; new task set; audit trail | PARTIAL (OB-14 portal); joint MISSING |
| EX-08 | Withdrawn application | Terminal; gates closed | COVERED engine |
| EX-09 | EXPIRED → renewal | EXPIRED reachable and renewable | COVERED engine |
| EX-10 | Two-person violation (same actor approve twice) | Maker-checker refuse | PARTIAL ops Playwright |
| EX-11 | Flag OFF for portal / ops / provisioning | HTTP fail-closed / UI hidden | COVERED locked-flags ints |
| EX-12 | Unknown market pack | Fail closed | COVERED engine (N-8) |
| EX-13 | Empty task list / REJECTED status | Gates closed (no vacuous every) | COVERED engine (N-6) |
| EX-14 | FIXTURE verificationMode in “production” claim | Straight-through false; productionVerificationRequired | COVERED unit smoke |
| EX-15 | Partner forges readiness.documentIntelligence | Kiorex-held verification wins (OB-13) | COVERED platform int |
| EX-16 | WhatsApp without opt-in | No send (OB-12) | COVERED platform |
| EX-17 | Oversized applicant upload | Refuse before Base64 regex | COVERED platform CI tip |
| EX-18 | Go-live without verified mandatory tasks | Activation gates refuse (OB-11) | COVERED platform int |
| EX-19 | payReady / subscriptionReady false | Go-live refuse | PARTIAL |
| EX-20 | Mode D child reuses parent evidence without counsel policy | Marked NEEDS_COUNSEL; not production-approved | CODE only |
| EX-21 | Radiology Passport handshake simulated | Decision required; live handshake gated | COVERED unit simulated |
| EX-22 | Lab report release without signatory credential | Block when `lab.credential_register` ON | BUILT OFF; joint MISSING |
| EX-23 | Credential events OFF → marketplace still LIVE after expiry | Expected until OB-18 flag ON + consume proof | DOCUMENTED open |
| EX-24 | Org-import rollback / two-person | Commit/rollback paths | COVERED e2e `19-org-onboarding` |
| EX-25 | Connect go-live ADR-040 | Mode B-ish on real stack | COVERED e2e `22-standalone-connect` |
| EX-26 | Applicant portal a11y / AR | axe + RTL | PARTIAL apply Playwright |
| EX-27 | Ops SLA ageing / exception inbox | Single queue + reasons | PARTIAL OB-15 |
| EX-28 | KPI aggregates only (no PHI) | Funnel metrics | PARTIAL OB-19 private stack |
| EX-29 | Success nudge with MARKETING template without consent | Hold / refuse | LOCKED flag |
| EX-30 | Concurrent activation of same application | Optimistic concurrency / CAS store | COVERED store unit |
| EX-31 | Vertical without Connect screen (historical) | Must have Connect UI before Mode B proof | Radiology/Dental BUILT |
| EX-32 | Independent radiologist without MOH facility credential | Gate closed (N-5 content awaits counsel) | CODE; counsel GATED |

## Joint Playwright matrix (still OPEN)

Required for OB-33 DONE: Modes A–D × {Clinic, Pharmacy, Lab, Radiology, Dental, Staff} × org structures × EX-01…EX-32 on a private stack (xp harness pattern). No production flags.

Planned files (backlog): `e2e/test/2x-provider-onboarding-*.e2e.ts`.

## Related runnable today (not OB-33 complete)

| Asset | Path |
|---|---|
| Composition smoke | `kiorex-platform/.../onboarding-e2e-smoke.unit.spec.ts` |
| Applicant portal | `apps/web/e2e/apply/` |
| Ops + Mode D | `apps/ops/e2e/provider-ops-real.spec.ts` |
| KPIs / success | `apps/ops/e2e/onboarding-success/` |
| Org import / Connect | `e2e/test/19-org-onboarding.e2e.ts`, `22-standalone-connect.e2e.ts` |

## OB-34

Onboarding-specific k6 (`platform/ops/onboarding-load.k6.js`) is **MISSING**. Generic Pharmacy catalogue load exists only.
