# Insurance Security and Privacy

- Tenant isolation on all membership/claim queries (Clinic tests cover cross-tenant)
- Membership IDs treated as sensitive; not in cross-product events (`claimStateChangedData` omits memberRef)
- Secrets: `secret:` refs only; Curacel bearer never in config UI responses
- Simulated provenance cannot display as approved
- No PHI in general logs; card images only to approved OCR providers
- Role/purpose restrictions: not every provider sees every membership
- Egypt PDPL / FRA TPA licensing: counsel gate — see residual risk register
