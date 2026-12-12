# Current competitor analysis (V5, Part 25)

Prepared 12 Dec 2026 by the V5 experience workstream. Method: public first-party pages fetched and read on 12 Dec 2026. No logins, no scraping, no private data, no competitor code or assets copied. Earlier dated research (24 Nov 2026) is reused only where today's fetch failed and is labelled as such.

Evidence classes (Part 230): VERIFIED_PUBLIC_EVIDENCE, VERIFIED_PRODUCT_DEMO, VERIFIED_AUTHORIZED_TEST, PARTIALLY_SUPPORTED, NOT_PUBLICLY_VERIFIABLE, UNKNOWN.

Reading rule: a competitor's own marketing page proves what the competitor **claims**. It does not prove the capability works as described, and absence from a marketing page proves nothing. No row below says a competitor lacks something.

## 1. Sources read on 12 Dec 2026

| Ref | Competitor | URL | Result |
|---|---|---|---|
| C1 | Cliniko (clinic) | https://www.cliniko.com/features/ | read |
| C2 | PioneerRx (pharmacy) | https://www.pioneerrx.com/ | read |
| C3 | Clinisys (laboratory) | https://www.clinisys.com/ | read |
| C4 | RamSoft (radiology) | https://ramsoft.com/ | read |
| C5 | Dentally (dental) | https://www.dentally.co/ | read |
| C6 | AlayaCare (home care) | https://alayacare.com/ | read (first part) |
| C7 | Tour4Cure (Egypt medical travel) | https://tour4cure.com/ | read |
| C8 | Vezeeta (marketplace) | https://vezeeta.com/en | fetch refused (HTTP 403). Earlier dated research 24 Nov 2026 stays in `_docs/research/GROWTH_COMPETITIVE_RESEARCH.md` |
| C9 | Bookimed (medical tourism marketplace) | https://uk.bookimed.com/ | fetch failed. NOT_PUBLICLY_VERIFIABLE today |

## 2. What each competitor publicly claims

| Domain | Competitor | Claimed capabilities (their wording, condensed) | Evidence class |
|---|---|---|---|
| Clinic | Cliniko (C1) | Calendar with online booking and repeat appointments, customisable treatment-note templates, invoicing and payments, performance and marketing-channel reports, multi-location management, SMS, API. States over 65,000 practitioners in more than 95 countries (self-reported) | VERIFIED_PUBLIC_EVIDENCE of the claims; adoption numbers unverified |
| Pharmacy | PioneerRx (C2) | Integrated point of sale, mobile apps, customizable workflows, advanced reporting, dedicated support staffed by certified technicians, clinical eCare plans. Self-reported market-leading installs and satisfaction | VERIFIED_PUBLIC_EVIDENCE of the claims; ranking claims unverified. Page names no inventory, expiry or procurement feature |
| Laboratory | Clinisys (C3) | Configurable SaaS LIMS; LIS workflows "launching soon"; English only today. Self-reported 7,000 customers, 40 years | VERIFIED_PUBLIC_EVIDENCE of the claims. The page does not list analyzer, QC or chain-of-custody features: UNKNOWN from this page |
| Radiology | RamSoft (C4) | Cloud RIS, PACS, VNA; patient portal; AI orchestration with 10+ AI partners; self-reported 99.95% guaranteed uptime, 800+ practices, 22+ countries, 40% reduced case turnaround, 50% faster reporting, 97% coding accuracy | VERIFIED_PUBLIC_EVIDENCE of the claims; the percentages are vendor statements with no stated method |
| Dental | Dentally (C5) | Charting, AI notes, AI-assisted imaging detection, automated messaging, short-notice appointment filler, waitlists, online booking, digital forms, reminders, recalls, multi-site groups, NHS integration, structured onboarding with data migration | VERIFIED_PUBLIC_EVIDENCE of the claims |
| Home care | AlayaCare (C6) | Authorization tracking, EVV compliance, scheduling automation, Visit Optimizer, AI intake/scheduling/clinical/billing agents, voice-to-form, predictive client risk. Self-reported 10M+ visits per month, 1,000+ clients | VERIFIED_PUBLIC_EVIDENCE of the claims; scale numbers unverified |
| Medical travel | Tour4Cure (C7) | Egyptian accredited-hospital comparison (up to three), quotations, deposit, flights, hotel, transfers, visa letters, tourist packages, 24/7 concierge | VERIFIED_PUBLIC_EVIDENCE. Counts of hospitals and specialties are blank on the page |
| Marketplace | Vezeeta | See the 24 Nov 2026 study: listing structure, fees shown, Shamel subscription, sponsored labels | PARTIALLY_SUPPORTED (dated, not re-verified today) |

## 3. Comparison against Kiorly, limited to what evidence supports

Kiorly status comes from `_docs/qualification-2026-12-11/PRODUCT_MATURITY_SCORECARDS.json` (levels L2 and L3 on most surgical and identity capabilities; no numeric score assigned) and the sibling V5 evidence files as they land. Where neither side has evidence the cell says UNKNOWN.

| Dimension (Part 229) | Competitor evidence | Kiorly evidence | Conclusion |
|---|---|---|---|
| Core workflow depth | Cliniko, PioneerRx, Dentally, RamSoft publish broad feature lists | Product repos exist for all six verticals; depth per V5 sibling reports | UNKNOWN until sibling reports are linked; no parity claim |
| Intelligent automation | AlayaCare and RamSoft publish AI agent and optimizer claims; Dentally publishes AI notes | Business Action Center and detectors exist; verified outcomes not yet established | No claim of lead. Competitors claim comparable automation |
| Localization (Egypt first) | None of C1 to C6 states Arabic or Egyptian Arabic support on the pages read | Arabic and English exist in Kiorly product surfaces | NOT_PUBLICLY_VERIFIABLE for competitors (absence on a page is not absence of support) |
| Connected care across verticals | Each competitor is single-domain on the pages read | Kiorly has one identity and one ecosystem | Structural difference in scope only; not evidence the connection works better |
| Medical travel | Tour4Cure pairs hospital comparison with flights, hotel and visa letters | Kiorly agency product is an operating system for independent agencies, not a travel operator | Different business model; comparable only for the hospital-quote step |
| Pricing | Not shown on any page read | Not decided | UNKNOWN |

## 4. Rules this document follows

- No sentence says a competitor lacks a capability.
- Vendor statistics are quoted as vendor claims.
- Kiorly's own claims are limited to what its evidence files support.
- Re-run before launch: the fetch tool was refused by Vezeeta and failed on Bookimed today; both need a manual or authorised-demo review.
