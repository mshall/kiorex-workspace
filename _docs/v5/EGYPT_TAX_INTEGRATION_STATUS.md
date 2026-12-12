> **SUPERSEDED 12 Dec 2026 (V5.1 Part 3).** This note described an ETA integration as a possible future adapter and left the "integrator" question open. That is withdrawn: submitting to a tax authority for a provider is **PROHIBITED_BY_FOUNDER_POLICY**, not a feature awaiting credentials. The facts below are kept as history only. Current position: `../v51/PROVIDER_TAX_RESPONSIBILITY_BOUNDARY.md`. "Next steps" below are cancelled.

# Egypt tax integration status (V5 Part 17), 12 Dec 2026

Evidence label: **DISCOVERED / DOCUMENTED (partial)**. Nothing is implemented, no submission was made, no credentials were used. ADR-011 stands: Kiorly is not a tax authority and does not file taxes for providers.

## What was checked
- The Egyptian Tax Authority publishes an eInvoicing and eReceipt SDK site at https://sdk.invoicing.eta.gov.eg/ . The site describes the platform as the system taxpayers use to register issued documents and receive document-event notifications, and says the SDK is an initial version for early adopters; prerequisites are to be confirmed with ETA.
- Secondary sources (vendor and consultancy pages, not ETA) disagree on the e-receipt phase dates for healthcare businesses (April 2023 versus July 2024) and on timing (24 hours after issue versus validation before handing the receipt over).

## What is not established
- Which phase applies to each Kiorly customer type (clinic, pharmacy, laboratory, radiology, dental), the healthcare-specific data requirements, and the current timing rule. **UNVERIFIED**: needs the official ETA schedule and a tax adviser.
- Whether Kiorly will act as an integrator, or customers use an ETA-approved provider. Founder and counsel decision.

## Position
- Integration Hub state for the ETA adapter: **DISCOVERED**. Public label: PLANNED. No claim of ETA compliance may appear in product or sales copy.
- Next steps (not done): obtain the official phase calendar and SDK documentation; define the adapter capability matrix; build against the ETA pre-production environment with test taxpayer data only after the founder authorises registration; never submit real documents from this programme.
