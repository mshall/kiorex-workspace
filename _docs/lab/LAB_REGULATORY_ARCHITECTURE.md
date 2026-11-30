# Laboratory programme: regulatory architecture

30 Nov 2026. **Engineering description, not legal advice and not a regulatory position.** Nothing here has been reviewed by counsel or any regulator. Open items: NH-LB-014, 024, 056; D-L01, D-L02, D-L04, D-L10, D-L12.

## 1. Four different things the product must never blur
| Concept | What it is in this product | What it is not |
|---|---|---|
| **Professional approval** | A named, licensed signatory (licence number recorded) signs the report in the Lab; for revocation a second signatory approves where two exist | Not proof of the licence's validity: `signatoryLicenceNo` is entered by the lab; no registry integration (L-16, regulator) |
| **Platform integrity attestation** (`PLATFORM_ATTESTED`) | HMAC-SHA256 seal over report id, org, order, version, content hash, signed time, written in the same transaction as the report version (ADR-064). The same label is used for electronic lab orders (SHA-256 snapshot) | Not a legal signature, not an organisational seal, not identity proof of the signer. The public page prints `notALegalSignature: true` |
| **Legal / qualified signature or seal** | **Absent.** Needs a licensed trust-service provider per country (L-61, P2) and a founder/counsel decision (D-L04) | Nothing in code produces one |
| **Facility verification / accreditation** | A state machine (ADR-087): the lab submits evidence, two different platform reviewers decide; accreditation shown as "claimed by the lab (not verified)" until verified, "expired" after its end date | Not a regulator's licence; no official registry link; no Egyptian rule list shipped |

## 2. Assurance levels on a report (never upgraded afterwards)
`PLATFORM_ATTESTED` (key present at signing) · `HASH_ONLY` (no key at signing; hash comparable, no seal) · `LEGACY_UNATTESTED` (signed before ADR-064; no back-fill). Key custody: `REPORT_ATTESTATION_KEY` from the secrets manager; KMS-held key per market is D-L10 (open). A dropped retired key shows `KEY_UNAVAILABLE`, never "verified".

## 3. Controls that exist (with evidence)
Append-only report versions and audit log (DB triggers); revocation once-only (trigger) with maker-checker; consent per release channel; consent evidence required to send structured values to the vault; QC gate re-checked in the database; prescriber-verified gate on electronic orders (default ENFORCE, fail closed); restricted tests blocked unless authorised; no auto-initiated chargeable test (reflex needs authorisation); public verify throttled with uniform 404; synthetic data only; standalone tenants emit no events.

## 4. What is awaiting people, not code
| Item | Who |
|---|---|
| Documents that prove a lab in Egypt; who approves (D-L01, NH-LB-024) | counsel, QA, founder |
| Referral-only tests, home-collection list, retention, critical-result window (D-L02, NH-LB-056) | counsel, medical |
| Legal signature or seal provider (L-61); order signature trust level (D-L04) | counsel, provider |
| Pathologist sign-off: reference intervals (NH-LB-013), QC rules (NH-LB-005), measuring ranges and `<`/`>` reporting (NH-LB-054), validation gate (NH-LB-027), microbiology breakpoints (NH-LB-041) | pathologist |
| Counsel memo before `kiorex.lab_bookings` unlocks (D-L12, NH-LB-014) | counsel, founder |
| Medical-device software classification of any result-interpretation or AI feature | regulatory consultant (not assessed) |
| Data-protection position: on-premises PHI copy in the gateway queue; residency (`data-cells.json`) | counsel |
| Accreditation (e.g. ISO 15189 or local body) | the lab and its body; the product only stores evidence and does not accredit |

## 5. Wording rules for every screen, PDF and document
Say "platform integrity attestation", never "digitally signed" without qualifying. Say "prescriber verified by the issuer" or "NOT verified". Say "claimed by the lab" for unverified accreditation. Never write certified, approved, compliant or validated for hardware, clinical content or regulation.
