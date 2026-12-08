# Insurance Revenue Cycle Management

Engine helpers in `insurance-rcm.ts`:

- Receivables ageing buckets 0–30 / 31–60 / 61–90 / 90+
- Remittance match with MATCHED / SUGGESTED / UNMATCHED / DUPLICATE
- Denial work-item ageing + write-off approval gate
- Metrics with published definitions (`computeRcmMetrics.definitions`)

Product UI dashboards remain vertical-owned. Do not auto-write-off.
