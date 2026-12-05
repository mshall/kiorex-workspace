# Provider onboarding implementation tracker (updated 5 Dec 2026)

Machine JSON: `IMPLEMENTATION_TRACKER.json` (engines **0.14.0**). Risk register: `RISK_CLOSURE_2026-12-05.md`.

## Done this wave

- [x] Ops + API kinds: RADIOLOGY, DENTAL (enrolment, leads, i18n en/ar)
- [x] Engines `providerOnboarding` **0.14.0** (`adviceFor`, pack loader, activationDecision, fixture fence)
- [x] Wave 3 product items OB-22–32 (flags OFF); see `CHECKPOINT_2026-12-04.md`
- [x] **Risk closure:** N-1…N-4, N-6…N-9 CLOSED; N-5 CODE CLOSED; D-0/D-1/D-3 FIXED (`RISK_CLOSURE_2026-12-05.md`)
- [x] Clinic ON-04 strip + document-intelligence behind `clinic.onboarding_provider_policy` OFF (N-4 / OB-22)
- [x] Guided WhatsApp: opt-in + launch-locked flag + APPROVED template only (N-3 / OB-12)
- [x] Kiorex-only verification record (N-2 / OB-13)
- [x] Government registry gate (EMS/EDA/MOH): `AWAITING_HUMAN_CONFIRMATION` by default; live only after `KX_GOV_REGISTRY_LIVE`

## Remaining (not closable in code alone)

- [ ] Live Passport client-credentials ping replacing WARN/SIMULATED radiology handshake (G-XP-01)
- [ ] Playwright cross-product Modes A–D (OB-33) + exception catalogue (OB-34)
- [ ] Founder: require CI checks on `kiorex-platform` `main` (D-2 / OB-20)
- [ ] Founder confirmation to enable live EMS/EDA/MOH (`KX_GOV_REGISTRY_LIVE`)
- [ ] Counsel: Egypt pack content (N-5) + Provider Passport cross-org share

## Blocked / human-gated

- Real EMS/EDA/MOH production verification (government APIs) — **awaiting human confirmation**
- Data residency production gate (existing Cursor rule)
- Meta WhatsApp template approval (live)

## Evidence labels

| Item | Label |
|---|---|
| Engines provider-onboarding | BUILT + unit FIXTURE_TESTED |
| Ops RADIOLOGY/DENTAL kinds | BUILT |
| Platform policy on intake | BUILT |
| Clinic ON-04 providerPolicy | BUILT + LOCAL smoke |
| Ops policy panel | BUILT |
| Clinic web policy strip | BUILT |
| Pharmacy/Lab/Rad/Dental connect policy | BUILT + unit FIXTURE_TESTED |
| Rad/Dental connect | BUILT (logic FIXTURE_TESTED; live Kiorex intake UNVERIFIED until joint deploy) |
| Mode A/B/C fixture smoke | FIXTURE_TESTED |
| Document intelligence (platform+Clinic) | BUILT + unit FIXTURE_TESTED |
| Guided MessagingHub onboarding | BUILT + unit FIXTURE_TESTED |
| Mode D enterprise policy | BUILT + unit FIXTURE_TESTED |
| Radiology Passport simulated handshake | BUILT + unit FIXTURE_TESTED (live G-XP-01 UNVERIFIED) |
| Government registry human gate | BUILT + unit FIXTURE_TESTED (live BLOCKED until founder confirm) |
| Pharmacy/Lab Connect policy UI | BUILT |
| Onboarding composition E2E smoke | FIXTURE_TESTED |
