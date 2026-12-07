# Readiness scorecards (Strategic Risk Mitigation — 7 Dec 2026)

Labels: **code-written** · **locally-tested** · **integration-tested** · **authorized-pilot-ready** · **production-proven**

Marketplace enablement, live Pay, live messaging, Gate G: **NO-GO** for all products.

| Product | Core standalone flow | Marketplace optional | Billing / trial | Continuity (Gate F) | Privacy / counsel | Verdict |
|---|---|---|---|---|---|---|
| Clinic (+ Nurse edition) | integration-tested (local) | code-written + unit (flags OFF) | locally-tested PARTIAL | PARTIAL evidence | EXTERNAL-BLOCKED | **CONDITIONAL GO** Mode A local only |
| Pharmacy | code-written / sibling tip | MISSING adapter | PARTIAL | PARTIAL | EXTERNAL-BLOCKED | **NO-GO** pilot select |
| Lab | code-written / sibling tip | MISSING adapter | PARTIAL | PARTIAL | EXTERNAL-BLOCKED | **NO-GO** pilot select |
| Radiology | code-written PARTIAL | MISSING | PARTIAL | PARTIAL | EXTERNAL-BLOCKED | **NO-GO** |
| Dental | separate repo tip | MISSING | PARTIAL | PARTIAL | EXTERNAL-BLOCKED | **NO-GO** |
| Kiorex patient | activation landing unit | flags OFF | N/A SaaS | PARTIAL | EXTERNAL-BLOCKED | **NO-GO** enablement |

## Independent GO/NO-GO rules

1. A gated defect in one vertical must not block unrelated Mode A Clinic releases (`[skip ci]` / product flags).
2. Pilot-ready requires counsel rows closed + flag evidence + support RACI staffed — none are closed for marketplace.
3. Production-proven requires live cohort metrics — **not claimed**.
