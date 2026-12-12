# Pharmacy SKU profitability qualification (V5 Part 5)

Dated 12 Dec 2026. `GET /profit-center/sku-profitability` (PR 18, merged, DEPLOYED to kx-test; not called with real data).

- Basis: ACTUAL gross margin from sales, returns and lot unit cost for a period. Contribution is a separate basis and shows ESTIMATE when carrying cost is applied.
- A SKU with any lot of unknown cost shows no margin (never zero margin).
- Returns reduce net sales; cost of returned units is taken off cost of goods sold.
- Not included: expiry loss allocation, carrying cost allocation, rebate allocation. The response states this.
- Tests: 22 unit tests on the pure core (`profit-center.core.node.test.ts`). The SQL in the service was typechecked and runs in CI only through the OpenAPI export, not against seeded data: **UNVERIFIED against a database**.
- Next: a seeded integration test with known margins, then a screen.
