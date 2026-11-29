# ADR-085: Lab service level indicators and KPI definitions (spec section 43)

**Status: Implemented in kiorly-lab on 30 Nov 2026 (not deployed).** Backlog L-P0-9.

## Decision
1. `GET /ops/sli` (permission analytics.read) computes the 20 indicators of spec section 43 per organisation from persisted data, with a window (default 24 h). Empty windows answer NO_DATA, never zero or a guess. `GET /ops/sli/definitions` returns the exact definition, source and proposed target of each; `GET /ops/metrics` is the same numbers in Prometheus text format.
2. API availability and latency, order and appointment success rates come from **process-local** request statistics (middleware, route classes with ids stripped, one hour of minute buckets). They describe this API process since it started, not fleet or user-perceived availability.
3. Settlement discrepancies are marked NOT_MEASURABLE_HERE: the statement is held by Kiorex.
4. Targets are **proposals** (`targetValidated: false` on every definition). No load, soak or synthetic test has been run, so nothing here claims an availability or scalability result.

## Not done
Distributed tracing, dashboards, alert rules and synthetic monitoring belong to the shared observability platform; the Lab exposes the numbers they need.
