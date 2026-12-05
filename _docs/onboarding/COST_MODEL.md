# Provider onboarding — cost model (OB-37 draft)

Status: **DRAFT / BUILT (docs)** — 5 Dec 2026. Not a pricing commitment. No invented fees.

## Purpose
Give the founder a single place to score onboarding programme cost drivers before enabling portals (OB-14/15/21) or live KYC/OCR (OB-38/39).

## Cost drivers (qualitative until quotes exist)

| Driver | When it starts costing | Notes |
|---|---|---|
| Applicant portal uploads / malware scan | Flag ON + traffic | Storage + ClamAV (or ASV) compute |
| Ops centre queue | Flag ON | Ops seats and SLA overtime |
| KYC / OCR / e-sign vendors | OB-39 contracts | Per-check fees — **NEEDS_HUMAN quotes** |
| Live gov registries | OB-38 | Contract + per-lookup — **NEEDS_HUMAN** |
| Meta WhatsApp templates | OB-12 live | Meta conversation pricing |
| AI consultant (OB-35) | Flag ON | Model tokens + PHI guard budget |
| Load / capacity (OB-34) | Before enable | k6 scenarios not yet run |

## What is already paid (kx-test)
- Host + Postgres container, CloudFront static sites, pay-alert CloudWatch (~USD 0.80/mo for pay metrics).
- No onboarding-specific vendor invoices yet (mocks/fixtures).

## Decision needed
Founder: approve vendor RFPs (OB-39) and Meta templates before any cost line becomes real.
