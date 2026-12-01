# Mobile apps

*Handbook 07 of 12. Status as of 1 Dec 2026. Deep documents: `../mobile/MOBILE_STATUS_AND_TESTING.md`, `../mobile/MOBILE_APP_DESIGN.md`, `../mobile/FEATURE_TIER_MATRIX.md`, ADR-033.*

## Two apps

```mermaid
flowchart TB
  subgraph Patient["Kiorex patient app (com.kiorex.app)"]
    P1["Find and book doctors"]
    P2["Record vault and imaging results<br/>read-through"]
    P3["Prescriptions: choose a pharmacy"]
  end
  subgraph Staff["Kiorly staff app (com.kiorly.app, plain 'Kiorly')"]
    S1["Clinic and Nurse"]
    S2["Pharmacy"]
    S3["Lab"]
    S4["Radiology"]
    S5["Dental"]
  end
  API1["Kiorex platform API"] --> Patient
  API2["Clinic, Pharmacy, Lab, Radiology and Dental APIs"] --> Staff
```

- One Kiorly staff app holds every module; entitlements decide what a user sees (ADR-033, tiered mobile entitlements, safety never paywalled). The name is plain **Kiorly**, never "Kiorly Team" or "Kiorly Work".
- Store policy forbids in-app purchase: upgrade links go to the web.

## Status

| Item | Status |
|---|---|
| Staff app against real local Radiology and Dental APIs | Simulator pass 1 Dec 2026 (iOS 27.2, iPhone 17e): sign-in fixed, odontogram shows all 32 teeth, jest 599 pass |
| Patient app imaging screens, EN and AR RTL | Fixture mode; jest 382 pass |
| Dental patient screens | jest only; **not run on a simulator** |
| Android and real devices | **Not run** |
| Store submission | **Not done**; accounts, declarations and listings are founder items |
| Known gaps | Large-title screens on iOS 27 (only Imaging fixed); sign-in screen maps every 404 to "invalid credentials" |

Evidence: `../mobile/screenshots-2026-12-01/`.
