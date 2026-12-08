# Standalone and Connected Identity Modes

## Standalone (required always)

- Local patient registration works without Kiorex / EMPI availability.  
- Local duplicate detection via engine matcher on tenant data.  
- No mandatory Kiorex account.  
- No automatic clinical sync.  
- Identity link status may remain `UNLINKED` / `PROVISIONAL`.

Clinic offline drafts (encrypted, 24h) and emergency provisional registration already support disconnected care.

## Connected (authorized only)

- Central resolution, Health Passport QR, patient-mediated historical claims.  
- Requires market + org policy + lawful purpose.  
- Connectivity alone does **not** grant clinical data access.  
- Acquisition activation ≠ identity link ≠ clinical authorization.

## Outage behaviour

| Condition | Behaviour |
|-----------|-----------|
| Identity service / marketplace down | Local registration continues |
| eKYC provider down | Manual / document-capture fallback; no fabricated success |
| Reconnect | Pending sync + human review for ambiguous matches; no silent low-confidence merge |
