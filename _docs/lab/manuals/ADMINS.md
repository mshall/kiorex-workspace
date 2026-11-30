# Manual: administrators (lab owner or director, and Kiorex platform ops)

## A. Lab owner or director (Kiorly Lab web)
**First setup** (from the docs, `kiorly-lab/Docs/DEPLOYMENT.md` and `RUNBOOK.md` hold the technical steps): create the lab, branches, staff roles, catalogue, price list, signatories (each needs a licence number).

**Verification and policy** (`/compliance`)
1. *Facility verification*: enter licence, director and evidence reference, then submit. Two different Kiorex reviewers decide; the screen cannot approve you. Until then nothing shows as verified. Accreditation you enter shows "claimed by the lab (not verified)" and later "expired" after its end date.
2. *Policy rules*: propose rules (restricted tests, retention, critical window) with their source; a different person approves. No Egyptian list is shipped: take your own advice.
3. *Participation switches*: Marketplace, Verification network, B2B referral. All off for new standalone labs. Turning on needs a verified facility (marketplace also needs connected mode). Turning off is always allowed; records stay.

**Safety settings**: report revocation policy (`reportRevokeApproval`: owner or director may override the second-signatory default); on-call contacts and outage procedure (`/critical-fallback`); gateway keys (`/devices`); validation badge for instruments (HARDWARE_VALIDATED needs evidence and an owner or director; do not set it without a signed validation record).

**Connection to Kiorex** (`/kiorex-connect`): connected mode emits events; standalone writes none. AI assist has two switches (platform variable and lab setting), both off; there is no screen for it yet.

**Reports**: KPI (`/kpi`), multi-branch (`/consolidated`) and scheduled exports (downloads need sign-in).

**Deployment-level secrets** (for whoever deploys, not for the lab): `REPORT_ATTESTATION_KEY` (32+ chars, from the secrets manager, plus `REPORT_ATTESTATION_KID`; old keys in `REPORT_ATTESTATION_OLD_KEYS`). Without it new reports are HASH_ONLY and no attestation is claimed. `AI_ASSIST_ENABLED` stays unset. Do not deploy without the founder's go-ahead.

## B. Kiorex platform ops
- **Facility review** (API only; no screen yet): `GET /admin/lab/facility-review` lists the queue. One ops user proposes (`POST .../proposals`), a **different** ops user confirms (`.../confirm`), or the maker cancels. The Lab makes the final decision; a Lab refusal is recorded as REFUSED with a closed code.
- **Feature flags**: `kiorex.lab_bookings`, `kiorex.diagnostic_wallet`, `kiorex.lab_compare`, `kiorex.lab_orders`, `kiorex.lab_order_intake`, `kiorex.wallet_ocr` are launch-locked. Unlocking needs the founder's recorded gate evidence (counsel memo NH-LB-014 for bookings). `kiorex.lab_orders` also depends on `kiorex.telemedicine`.
- **External doctor partners**: keys are set in `LAB_INTAKE_PARTNERS=keyId:secret,...`; the Lab's product key for facility posts must be provisioned (NH-LB-063).
- **Never** record `market.eg.live` from code or as an agent; it is the founder's.

## C. Support checklist
Report shows REVOKED: check Revocations. Gateway silent: Devices > status, key expired or revoked. Order refused: check the lab's refusal code (digest, version, expired, cancelled, superseded, already used). Value missing in wallet: consent evidence or UCUM allow-list (unknown units are omitted).
