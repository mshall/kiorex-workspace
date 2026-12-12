# Kiorly's own corporate financial boundary (V5.1 Part 15), 12 Dec 2026

Kiorly keeps a separate legal and financial context for its own revenue and obligations. It is never merged with a provider's.

## What belongs to Kiorly
SaaS subscription revenue, approved marketplace fees, authorised transaction fees, AI usage charges, automation subscriptions, integration charges, other approved company revenue, and Kiorly's own expenses. Code: `KIORLY_REVENUE_STREAMS` and `kiorlyRevenueMinor` in `platform/engines/tax-boundary.ts`.

## What does not
Provider invoices, provider payments received through Kiorly Pay, provider tax lines and total marketplace GMV. A GMV line owned by a provider, or tagged `PROVIDER_GMV`, adds zero to Kiorly revenue (tested). Only the approved Kiorly fee is Kiorly revenue.

## Rules
1. Kiorly is responsible for its own applicable corporate and fiscal obligations. Those obligations are Kiorly's, handled by Kiorly's own advisers and finance function.
2. Nothing in the provider-facing product handles Kiorly's filings, and nothing in Kiorly's corporate filing reuses a provider's credentials, certificate or key.
3. Any future integration for Kiorly's own corporate obligations must be scoped, authorised and qualified separately, and must not share code paths, secrets or configuration with provider features.
4. A Kiorly commission invoice to a provider is a Kiorly document (B2B). Its VAT treatment is a Kiorly adviser question (payments decision D30, `EGYPT_TAX_DOCUMENT_SCOPE.md` question 8). No engineering action is taken on it here.
5. Kiorly revenue reports must be built from Kiorly-owned records only.

## Status
FIXTURE_TESTED: revenue classification function. NOT_DONE: a Kiorly finance ledger or reports (this change adds no ledger; a general ledger already exists elsewhere and must not be duplicated). Open: adviser view on Kiorly's own invoices (founder action, already listed).
