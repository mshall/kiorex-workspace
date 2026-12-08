# Medical travel integration SDK

**Status:** FIXTURE_TESTED (pure rules) · No live partner SDKs invented

## Modes

MANUAL → SEMI_AUTOMATED → FIXTURE_INTEGRATED → SANDBOX_INTEGRATED → PRODUCTION_INTEGRATED  

Production transition is **hard-blocked** in `surgical-travel.ts` until founder/contract evidence exists.

## Supported ops without commercial APIs

- Record accommodation / transport reservations manually  
- Disruption planning (recalc dependencies; surgery reschedule needs provider auth)  
- PHI-minimized partner payloads  

## Not in this wave

Documented partner OpenAPI clients, scraping, unauthorized booking portals.
