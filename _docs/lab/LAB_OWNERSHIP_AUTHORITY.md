# Laboratory programme: ownership and authority map

30 Nov 2026. "Authority" = the one system whose record counts; copies are labelled copies. Extends the table in `LAB_BACKLOG.md` section 1.3 with what is now built.

## 1. Data authority
| Object | Authority | Copies and what they may do | Evidence |
|---|---|---|---|
| Patient, lab-side order, specimen, result, report version | The Lab tenant (`orgId` scoping, app-level) | Kiorex wallet: released, versioned copies only; withdrawn when the Lab revokes | `tenancy-rbac.e2e`; ADR-076, 080 |
| Electronic lab order | Issuing Clinic (immutable snapshot, SHA-256) | Lab working copy after verifying digest/version/validity; Kiorex keeps status and the issuer's envelope | ADR-086, 088, 092 |
| Order for an external doctor | Kiorex intake record (partner HMAC) | Lab verifies as for any order; never forwarded to a Clinic | ADR-079, 092 |
| Report authenticity, revocation | The issuing Lab | Public verify shows status only; wallet and Clinic copies marked WITHDRAWN on `LabReportRevoked` | ADR-064, 080 |
| Facility verification and accreditation state | Decision made in the Lab on two platform reviewers' signed decisions; Kiorex ops proposes and confirms (maker-checker) | Kiorex displays "verified" only from a VERIFIED, unexpired record | ADR-087, 092 |
| Policy rules (restricted tests, retention, critical window) | The lab's own versioned rules, proposer and approver differ | None shipped for Egypt (counsel needed) | ADR-087 |
| Payment and commission | Kiorex Pay for MARKETPLACE-origin orders; Lab invoices for standalone | Commission only for `origin = MARKETPLACE` | ADR-078; `commission-rate.e2e` |
| Device message | Gateway queue until cloud ACK; then Lab `AnalyzerMessage` (raw hash) | Gateway keeps sealed dead letters | ADR-081, 091 |
| Wallet structured values | Kiorex vault (patient-owned) | Shares and caregiver access are grants, revocable | ADR-076 |
| Catalogue | Lab (own tests); Kiorex reference mirror is read-only | LOINC mapping needs licence acceptance | ADR-063 |

## 2. Who may act (Lab roles; `StaffRole` in the Lab schema)
OWNER, LAB_DIRECTOR, AUTHORIZED_SIGNATORY, TECHNOLOGIST, PHLEBOTOMIST, RECEPTION, BRANCH_MANAGER, SUPERVISOR, FINANCE. Navigation and routes are permission-gated (see `kiorly-lab/Docs/LAB_STAFF_SCREENS.md`).

Maker-checker pairs (the proposer can never be the approver):
| Action | Maker | Checker |
|---|---|---|
| Report revocation (2+ signatories) | one signatory | a different signatory |
| Policy rule | proposer | a different person |
| Facility decision (platform side) | ops user | a different ops user |
| HARDWARE_VALIDATED badge | evidence entrant | owner or director only; DB refuses without evidence, validator, date |
| Competency assessment | assessor | never the person assessed (DB check) |
| Reflex test added by amendment | requester | someone who can validate results |

## 3. Code ownership (who edits what; one writer at a time)
| Stream | Repo and paths |
|---|---|
| Lab engine, gateway, web | `kiorly-lab` (`apps/api`, `apps/gateway`, `apps/web`) |
| Contracts | `kiorex-contracts` (merge first for anything cross-product; 1.18.0) |
| Clinic orders | `clinics-management` `clinical/*` (branch `kiorex`, then `main`) |
| Kiorex diagnostics, wallet, ops | `kiorex-platform` (`diagnostics/`, `lab/`, `records/`, `ops`) |
| Docs and ADRs | workspace `_docs/lab`, `_docs/adr` (ADR numbers via `scripts/adr-new.sh`) |
Standing rule: no cross-product imports (KX-01); the contract package is the only shared code.

## 4. Never decided by code
`market.eg.live` and launch-locked flags (`kiorex.lab_bookings`, `kiorex.diagnostic_wallet`, `kiorex.lab_compare`, `kiorex.lab_orders`, `kiorex.lab_order_intake`, `kiorex.wallet_ocr`) are founder decisions with gate evidence. On-call and critical chain membership is the lab's decision (D-L06).
