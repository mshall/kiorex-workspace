# Country Pack architecture (R12)

## Model

**Global Core** (shared engines, vertical domains, authz, audit) + **versioned Country Pack** (locale, currency, timezone, identifiers, consent/retention, residency/transfer, vendors, clinical signature rules, approval state).

Deny-by-default: missing pack / not live / missing required policy → refuse gated feature. Cross-border PHI denied unless both packs allow and counsel evidence exists.

## Egypt

- Market pack EG exists; `market.eg.live` evidence still founder-owned.
- Huawei Cairo target + AWS strategy: see DATA_RESIDENCY_DECISION — **government permission undecided** (canvas).
- ADR-011: no automated tax-authority reporting.

## Synthetic second market

- Fixture code `ZY` in `platform/test/country-pack-conformance.node.test.ts` — deny live features and cross-border PHI.
- Does **not** activate any real market or migrate PHI.

## Future packs (approval roadmap)

| Market | Engineering seam | External prerequisites |
|---|---|---|
| Saudi Arabia | Country pack + NPHIES adapter stub later | PDPL / health rules / local counsel |
| UAE | Pack + HIE constraints | Federal/emirate rules / counsel |
| One EU member | Pack + GDPR/EHDS profile | Founder selects country; counsel; MDR/AI by purpose |

## Data residency / transfer map (inventory)

| Surface | Default | Cross-border PHI |
|---|---|---|
| Primary DB | Region-bound cell | Deny default |
| Object storage (uploads) | Same cell / RETAIN bucket | Deny default |
| Logs / metrics | Redacted; region policy | No PHI |
| AI vendors | Adapters OFF / redaction | Deny patient prompts in tests |
| Backups | Same residency class | Deny default copy abroad |

No live provisioning from this program.
