# Execution checkpoint — Strategic Risk Mitigation

**Updated:** 2026-12-07  
**Clinic tip (pre-commit):** `cea0fc05` + local ADR-110 invite/migration work  
**Workspace tip (pre-commit):** `5e7c39b` + `_docs/risk-mitigation-2026-12-07/`  
**Hard stops:** no deploy, no live Pay/messaging/invites, no Dr Ahmed mutation, no Gate G claim, no push without founder auth

## Wave status

| Wave | Status | Notes |
|---|---|---|
| 0 Discovery | **DONE** | Risk register, gap matrix, manifests, §9 artifacts |
| 1 Safeguards | **DONE (local)** | Invite permission durable path OFF; send blocked; country-pack deny test; security matrix |
| 2 Adoption | **PARTIAL** | Specs + economics fixture; concierge UI / other-vertical adapters still open |
| 3 Ops | **DOCS DONE** | RACI + runbooks; staffing EXTERNAL-BLOCKED; rehearsal not run |
| 4 Release decision | **NO-GO enablement** | Manifest written; Mode A local CONDITIONAL GO only |

## Closed this session

| ID | Item | Evidence |
|---|---|---|
| §9 | All twelve required output files | `_docs/risk-mitigation-2026-12-07/*` |
| R05 | Durable invite + permission API + staff card | Clinic `acquisition-invite*` + migration `20270408160000_*`; flag OFF; send → `INVITE_SEND_DISABLED` |
| R12 | Country-pack deny-by-default | `platform/test/country-pack-conformance.node.test.ts` |
| R06 | Unit economics synthetic reconcile | `unit-economics-fixture.json` + node test |
| R10 | Trust Charter draft | `TRUST_CHARTER_DRAFT.md` |
| R11 | Ops RACI | `OPS_RACI_AND_RUNBOOKS.md` |

## Next actions (resume)

1. Authorized Clinic commit with `[skip ci]` if founder wants GitHub sync (additive migration + invite path).  
2. Pharmacy/Lab/Dental/Radiology evaluate-only acquisition adapters (flags OFF).  
3. MessagingHub template fixtures (still no send) once Meta copy approved.  
4. Non-founder operator synthetic rehearsal (R11).  
5. Gate F full product evidence collation — founder/SRE.  
6. Keep all regulated flags OFF.

## Commands

```bash
# Clinic unit
cd Work/kiorly-clinics-management && npx prisma generate --schema apps/api/prisma/schema.prisma
npm run test:unit -w api -- --test-name-pattern "ADR-110 invitation|marketplace acquisition"

# Platform country pack
cd Work/kiorex-v2/platform && node --test test/country-pack-conformance.node.test.ts

# Economics fixture
cd Work/kiorex-v2 && node --test _docs/risk-mitigation-2026-12-07/unit-economics-fixture.node.test.ts

# Before any push
cd Work/kiorly-clinics-management && npm run ci:test
```

## Residual P0 blockers (not engineering alone)

| Blocker | Owner |
|---|---|
| Gate G counsel / clinical / PDPC | Counsel + founder |
| PSP sandboxes + Gate D funds-flow | Founder + counsel + CFO |
| Meta WhatsApp templates + secrets | Founder / vendor |
| Live malware scanner host | Founder / SRE |
| Arabic PDF font path on hosts | Founder |
| `market.eg.live` real gate evidence | Founder |
| Residency path A/B government permission | Founder + counsel |
