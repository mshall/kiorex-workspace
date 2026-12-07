# Provider Trust Charter (DRAFT — needs counsel + founder sign-off)

**Status:** DRAFT only. Not a contract. Not Accepted.  
**Risk:** R10  
**Related:** ADR-042 (Accepted growth numbers via founder canvas), ADR-110 (flags OFF)

## Principles

1. **Kiorly stands alone.** A provider can refuse Kiorex marketplace connection and still run full local care, billing and export.
2. **Patients the provider brings stay attributable to the provider.** Default attribution precedence is `PROVIDER_FIRST` (founder-ratified). No marketplace fee for provider-led patients under the ratified money policy (no charge for provider-led-then-marketplace).
3. **No silent use of clinical data for acquisition.** Invitation permission is purpose-specific and separate from marketing consent. No mass historical invites by default.
4. **Transparent fees.** Marketplace fees, if any, appear in reconciliation separately from direct storefront bookings.
5. **Portability.** Authorized export and customer exit preserve required clinical access during grace; records are not withheld as lock-in.
6. **Ranking ethics.** No undisclosed paid clinical favoritism. Sponsorship must be labeled if ever used.
7. **Complaints.** Providers and patients have a reason-coded opt-out and dispute path with audit.

## What engineering already enforces (when flags OFF)

- Acquisition evaluate/mint paths fail open for care and do not send messages while OFF.
- Commission links for Pharmacy/Lab/Nurse: **REPORTING_ACTIVE** for provider testing; **SETTLEMENT** stays gated (`_docs/growth/COMMISSION_LINK_GATE.md`).

## Open for counsel/founder

- Final Arabic/English patient and provider disclosure wording.
- Written provider-facing attribution page + two-admin ACTIVE policy in console.
- Whether any product ever pays commission on attribution (`commission-link`).
