# Founder nine choices — 7 Dec 2026

Source: founder chat answers. Canonical status: `_docs/founder-approvals/DECISIONS.json`.

## 1. R08 — Embedded radiology viewer framing

**Decision:** **Allow** embedded viewer (iframe) under a **CSP allowlist** of configured viewer origins.  
Sealed documents stay `frame-ancestors 'none'`. Diagnostic disclaimer remains.  
**Eng next:** report-editor embed pane + `frame-src` allowlist; OHIF/viewer host must allow Radiology staff origins only.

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

**Merchant of record:** the **radiology facility** (not the PSP).  
**Kiorly Pay** orchestrates; **channels** = Egypt rails (cards, Fawry, InstaPay, Vodafone Cash, we Cash, …) via licensed PSPs when sandboxes exist.  
**When charged:** **10%** of radiology fee on **booking confirm**; **remainder at facility before the session starts**.  
Live charge blocked until Pay-sandbox + Gate D.

## 6. review-markup

**Ship `reviewMarkupEnabled: false`** until Google review-snippet eligibility is verified.  
Default updated in `kiorex-platform` `growth-defaults.ts`.

## 7. Pharmacy / Lab / Nurse commission link

**World-class gate (recorded):**

1. **REPORTING_ACTIVE now** — partners can see attribution / `GrowthProductDecision` for testing and sales conversations.  
2. **SETTLEMENT remains gated** — no automatic commission charge until: ACTIVE rate+basis+start date, provider terms, finance/counsel, and Pay Gate D where money moves.

Do **not** invent rates. Founder’s “active immediately for testing” = reporting/visibility, not live settlement.

## 8. First new market

**Clarification:** Egypt (**EGP**) is the **current** market, not a “new” expansion market.  
Weekends Sat–Sun are calendar defaults; **provider schedules** decide working days.  
**Expansion country** (SA / UAE / EU member) still **needs_choice**.  
**Daily cost cap (explained):** a hard ceiling on **platform-borne variable spend per market per day** (MessagingHub marketing sends, AI tokens, paid ads recorded in campaign engine, optional SMS). It stops runaway spend if a loop or campaign misfires. It is **not** a clinic’s patient revenue cap and **not** quiet hours. Quiet hours already default ~21:00–09:00 Africa/Cairo for marketing; transactional care messages follow consent rules separately.  
**Ask when ready:** pick expansion `cc` + optional daily cap number (EGP or foreign currency).

## 9. Enterprise leads

**Owner:** Founder (CEO) **accountable**; pre-sales engineers + ops **responsible** for pipeline execution.  
No provider referral fee/credit unless separately decided. Opaque reference only when requesting contact from a referring clinic.
