# Surgical Pay and insurance integration

**Reuse only:** Kiorly Pay (E30) + E34 insurance. No second ledger.

- Fixture payment callback idempotency (`dedupePaymentCallback`)
- Insurance state UNKNOWN until verified; cannot display as approved
- Deposits/schedules map to case + quotation refs when Pay sandbox exists (Gate D still OPEN)
- Live money movement: NO-GO
