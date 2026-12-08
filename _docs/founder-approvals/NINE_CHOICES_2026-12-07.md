# Founder nine choices — 7 Dec 2026

Source: founder chat answers. Canonical status: `_docs/founder-approvals/DECISIONS.json`.

## 1. R08 — Radiology viewer framing

**Decision (updated 8 Dec 2026):** **Disallow** iframe embed. Open the configured OHIF/PACS viewer in a **new tab / external app only**.  
Sealed documents stay `frame-ancestors 'none'`.  
**Eng next:** RIS “Open viewer” = `window.open` / external URL only; do not add viewer origins to `frame-src`. (Supersedes the 7 Dec allowlist decision.)

## 2. R09 — Teleradiology (FD-R07)

**In (permitted):** transmit studies for night-hawk / primary remote read / subspecialty second opinion.  
**Out:** foreign (non-Egypt) radiologist final binding report for Egypt patient; using teleradiology to replace mandatory on-site radiologist/radiographer; offshoring imaging PHI without exemption.  
**Liability:** final report signed by **Egypt-licensed** radiologist; medico-legal liability with **signing radiologist and local acquiring facility**.  
**Eng next:** build behind `radiology.teleradiology` launch-locked **OFF** until counsel + centre licence evidence. No foreign final-sign path in product.

## 3. G-XP-01 — Live imaging booking (world-class recommendation, founder-approved)

| # | Choice | Rationale |
|---|---|---|
| API | **Reuse** Radiology signed booking/listing API; extend only if a gap remains | Matches prior 2a-A; Clarirad-class: RIS owns booking/accession |
| Passport identity | **Kiorex service client** via Passport **client-credentials** that Radiology trusts | 2b-A; machine-to-machine, not a staff user token |
| Facility ↔ partner | **Ops console map** `facilityId` → `partnerOrgId` (+ modalities, SLA, active window) | 2c-A; Clarirad-class marketplace maps practice ↔ reporting/partner service |

Live cutover still needs D15 hostnames and per-env client registration. Mock port remains default until then.

## 4. Offline clinical writes

**Allow-list (founder):** notes, vitals, clinical sign-off — queue offline, sync when online.  
**Safety still online-only:** money/dispensing, arrival geolocation, SOS, photos on device, MAR/sample collection, unsafe abort.  
Matches staff-app `QUEUEABLE` clinical set; `clinic.field_offline` flag-gated; Idempotency-Key replay; server conflict wins.

## 5. FD-R05 — Imaging payment

**Merchant of record:** the **radiology facility** (facility-level PSP onboarding/settlement).  
**Kiorly Pay** orchestrates; **channels** = Egypt rails via licensed PSPs when sandboxes exist.  
**When charged (8 Dec):** charge model **reopened** — pick **F1** (pay-at-facility 0%), **F2** (10% deposit pilot for eligible scans), or **F3** free-text. See `ANSWERS_2026-12-08.md` and `FD-R05_IMAGING_PAYMENT.md`.  
Live charge blocked until Pay-sandbox + Gate D.

## 6. review-markup

**Ship `reviewMarkupEnabled: false`** until Google review-snippet eligibility is verified.  
Default updated in `kiorex-platform` `growth-defaults.ts`.

## 7. Pharmacy / Lab / Nurse commission link

**World-class gate (recorded):**

1. **REPORTING_ACTIVE now** — partners can see attribution / `GrowthProductDecision` for testing and sales conversations.  
2. **SETTLEMENT remains gated** — no automatic commission charge until: ACTIVE rate+basis+start date, provider terms, finance/counsel, and Pay Gate D where money moves.

Do **not** invent rates. Founder’s “active immediately for testing” = reporting/visibility, not live settlement.

## 8. Market launch sequence (updated 7 Dec 2026)

1. **Egypt** first and current (**EGP**).  
2. **Next expansion: UAE and Saudi Arabia together.**  
3. Then **rest of GCC & Middle East.**  
4. Then **Europe.**

Weekends Sat–Sun are calendar defaults; **provider schedules** decide working days.  
No `market.<cc>.live` flipped from this decision. Country packs + residency/counsel required before SA/AE live.  
**Daily cost cap:** hard ceiling on **platform-borne variable spend per market per day** (comms, AI, recorded ads). Not clinic revenue; not quiet hours. Numbers still set per market at go-live.

## 9. Enterprise leads

**Owner:** Founder (CEO) **accountable**; pre-sales engineers + ops **responsible** for pipeline execution.  
No provider referral fee/credit unless separately decided. Opaque reference only when requesting contact from a referring clinic.
