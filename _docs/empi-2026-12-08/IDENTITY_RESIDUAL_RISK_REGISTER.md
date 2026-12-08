# Identity residual risk register

| ID | Risk | Severity | Mitigation | Residual |
|----|------|----------|------------|----------|
| IR-01 | False-positive cross-person link | Critical | Strong-id only verify; linking gate; human review | Always present at population scale |
| IR-02 | Shared family phone merge | High | Engine caps; Clinic sharedPhoneConfirmed | Human error |
| IR-03 | Uncalibrated probabilistic scores | High | Document as ranking aids; labelled eval pending | UNVERIFIED calibration |
| IR-04 | Format NID treated as proof | High | formatCheckOnly flags; docs | Staff training |
| IR-05 | Forwarded QR / invitation | High | Single-use jti; recipientBind; approval | Screenshot social engineering |
| IR-06 | Production mass-merge | Critical | Policy forbid; maker-checker; no agent mass-merge | Operator mistake |
| IR-07 | Cross-tenant directory harvest | High | Tenant scope; rate limits; minimal responses | Abuse attempts |
| IR-08 | Blind-index key compromise | High | KMS separation; rotation plan | Ops maturity |
| IR-09 | External eKYC invented success | Critical | Adapters disabled; no fabricated APIs | — |
| IR-10 | EG residency / PDPC | High | Launch gate; counsel | BLOCKED externally |
