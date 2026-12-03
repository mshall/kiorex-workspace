# Status update, 3 December 2026

*This chapter is the same in every engine volume (KX-35 to KX-41). It records what changed after the 1 December edition. Sources: ADR-101, `_docs/phase0/GATE_D_EVIDENCE.md`, `_docs/phase0/FINAL_ENGINE_SCORES.md`, `platform/traceability/gap-list.json`, `_docs/LLM_HANDOFF.md` sections 11 and 12, and the Clinic deploy run of 3 Dec 2026. Nothing here is a launch approval: Phase 0 stays NO-GO for an unconditional baseline.*

## At a glance

<!-- kpis -->
- **178/179** cross-product E2E tests passed, 0 failed, 1 documented skip
- **37 of 50** engines TESTED; mean score 70.3
- **4** ledgers plus the money chain with Gate D evidence (gate not marked)
- **20** open or tracked gaps (4 P0, 10 P1, 6 P2)
- **1** Clinic hotfix deployed (5af9e8f7)

## Single communication layer (ADR-101)

Accepted by the founder on 2 Dec 2026. The Kiorex MessagingHub is the only sender for every product: products call it through the signed communications API or events, and keep a small outbox of their own. Contracts 1.28.0 added the communications OpenAPI (19 purposes, five Communication events, six launch-locked flags); the Clinic now uses the contracts 1.33.0 template catalogue (one key per purpose). Every flag is launch-locked OFF and nothing is connected to a real provider.

```mermaid
flowchart LR
  subgraph P["Kiorly products"]
    C["Clinic"]
    PH["Pharmacy"]
    L["Lab"]
    R["Radiology and Dental"]
  end
  P -->|"signed request: purpose, template key, consent"| HUB["Kiorex MessagingHub<br/>one sender, flags OFF"]
  HUB --> WA["WhatsApp"]
  HUB --> SMS["SMS fallback"]
  HUB --> EM["E-mail"]
  HUB --> PU["Push"]
  HUB -.->|"Communication events: sent, delivered, failed, opted out"| P
```

Tested on the private cross-product stack: shadow and primary modes (F2, F3), OTP fallback (F1), Pharmacy and Lab sending while the hub is down (F4, F5), STOP round trip (F6), no PHI in messages (F9); the hub now falls back to SMS on a FAILED receipt (platform c921f036). F4b is a documented skip: no product queues OTP through the hub yet.

## Final cross-product E2E run

Run `xp-2026-12-03T00-24-08-576Z`, built from each repository's origin tip on a private stack (own Postgres, synthetic data; never kx-test, never the live Clinic): Clinic 33c6883e, platform c921f036, Pharmacy 067ae441, Lab 336f6b6e, Radiology 3d595e51, Passport 282c7928.

```mermaid
pie showData
  title Final cross-product run (179 tests)
  "Passed" : 178
  "Skipped (F4b, documented)" : 1
```

Lab report correction (G-P0-01) is proven on both paths: relayed through Kiorex (xp-04) and direct from the Lab to the Clinic (xp-04b). Open founder decision G-XP-05: should direct Clinic lab orders also receive structured result values?

## Gate D: financial integrity evidence

Gate D asks for financial invariants that are tested, not asserted. **Marking the gate satisfied is a founder decision.**

| Ledger | Evidence | What it proves |
|---|---|---|
| Kiorex Pay (E30, E31, E32) | kiorex-platform 8619b3c2 financial-invariants suite | Three seeded runs of 30 mixed operations, invariants after every step: balanced postings, replayed webhooks post once, refund bounds, payout runs once |
| Kiorly Clinic (E25, E29, E35) | workspace xp-98 Gate D Clinic suite (16be57f) | A split desk payment sent twice in parallel posts once; same key with another body refused; ledger invariants CL1 to CL9 |
| Kiorly Pharmacy (E25, E26, E30, E31) | kiorly-pharmacy 067ae44 | Three seeded runs x 30 operations: exact money, payments cover, refund and reversal symmetry, stock conservation, idempotent replay |
| Kiorly Lab (E25, E29) | kiorly-lab 3e66f2a | Every organisation nets to zero, parallel voids post one reversal, identical payments post once |
| Cross-product money chain | workspace xp-06, xp-99 | Deposit captured once, released on completion, one payout, settlement file imported once, reconciliation clean |

Not covered yet: real PSP behaviour (FIXTURE_TESTED only), counsel's funds-flow approval, Radiology and Dental charges, ledger restore and replay (Gate F).

## Engine scores

50 engines: 37 TESTED with new executed tests or measurements, 13 with existing suites executed only. Mean 70.3 (TESTED 69.8). No engine is marked complete; scores are maturity estimates, not launch decisions.

```mermaid
xychart-beta
  title "Engines by final score band"
  x-axis ["30-39", "40-49", "50-59", "60-69", "70-79", "80-89"]
  y-axis "engines" 0 --> 30
  bar [1, 1, 2, 12, 26, 8]
```

## Gap list

| Gap | Priority | Title | Status (3 Dec 2026) |
|---|---|---|---|
| G‑P0‑01 | P0 | Lab report corrections do not reach the ordering Clinic by event | Proven end to end on both paths (relay via Kiorex, xp-04; direct Lab to Clinic, xp-04b), 3 Dec |
| G‑P0‑02 | P0 | Consent revocation is not published (PatientConsentRevoked has no emission site) | Clinic closure pass 2 Dec: consent events on the transactional outbox, immediate revocation |
| G‑P0‑03 | P0 | WAITLIST_OFFER (wire-live) has no Kiorex handler for Clinic-originated offers | Closed on the Kiorex side 2 Dec; handler flag OFF |
| G‑P0‑04 | P0 | Phase 0 gates D, F and G unmet: financial invariants suite, operations (restore, rollback, capacity), regulatory | Open: gates D, F and G need founder, SRE and counsel |
| G‑P1‑01 | P1 | Contract pins lag the contracts index (Platform, Pharmacy, Lab pin 1.21.0; index 1.25.0) | Open; see gap-list.json |
| G‑P1‑02 | P1 | 17 registered events have no emission site (contract-only or constants-only) | Open; see gap-list.json |
| G‑P1‑03 | P1 | Registry producer metadata incomplete (Pharmacy and Lab also emit ReferralLink*; Radiology 13 and Dental 11 domain events unregistered) | Open; see gap-list.json |
| G‑P1‑04 | P1 | Duplicated outbox, audit and flag-gate implementations remain (G-02, G-03) | Open; see gap-list.json |
| G‑P1‑05 | P1 | Idempotent inbox and DLQ replay are not uniform (Clinic own inbox; DLQ only Lab, Radiology and Kiorex rx-relay; no controlled replay elsewhere) | Open; see gap-list.json |
| G‑P1‑06 | P1 | Failure-path coverage: scenarios with no test title found and none executed in this audit | Open; see gap-list.json |
| G‑P1‑07 | P1 | Kiorex route acknowledges 14 Clinic identity events without behaviour; matching not adopted by Pharmacy, Lab and Radiology as emitters | Open; see gap-list.json |
| G‑P1‑08 | P1 | Radiology and Dental are not deployed and PACS is fixture-only | Open; see gap-list.json |
| G‑P2‑01 | P2 | No named engineering owner per engine | Open; see gap-list.json |
| G‑P2‑02 | P2 | Path-signature adoption is a heuristic | Open; see gap-list.json |
| G‑P2‑03 | P2 | Local checkouts lag origin/main (platform by 33 commits, Clinic main by 15) | Open; see gap-list.json |
| G‑XP‑01 | P1 | Kiorex imaging port is mock-only: no HTTP hop Kiorex -> Radiology, and /me/imaging/reports reads the mock adapter | Open: no HTTP hop Kiorex to Radiology yet |
| G‑XP‑02 | P1 | Lab correction: the Kiorex wallet keeps the version-1 LAB_STRUCTURED record VERIFIED after a corrected version 2 is released | Closed on the Kiorex side 2 Dec (wallet supersedes the older version) |
| G‑XP‑03 | P2 | Clinic identity and registration events leave the Clinic only with PATIENT_IDENTITY_EVENTS_OUTBOX=on (default off) | Open; see gap-list.json |
| G‑XP‑04 | P2 | RECEPTIONIST cannot manage QR self-registration without a nav-tab grant (not in PATIENT_MUTATE_ROLES) | Open; see gap-list.json |
| G‑XP‑05 | P2 | Founder decision: should a DIRECT Clinic lab order (Lab -> Clinic, LAB_CLINIC_EVENTS=on, consent KIORLY_CLINIC_IMPORT) also receive structured result values? | Open founder decision |

## Clinic hotfix deployed (5af9e8f7)

The live Clinic now runs `5af9e8f7` (deploy pipeline succeeded 3 Dec 2026, 00:01 UTC). The release carries the access-levels hotfix (933ac566): a Group Supervisor can delete operations, three access levels are enforced by the API, and the organisation audit shows plain-language detail. `5af9e8f7` adds the matching tests (Playwright spec with its own synthetic operations).
