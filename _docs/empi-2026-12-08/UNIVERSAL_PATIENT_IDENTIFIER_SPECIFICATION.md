# Universal Patient Identifier Specification (KUPID)

**Status:** BUILT / FIXTURE_TESTED in `@kiorex/patient-identity` **0.2.0**  
**ADR ownership:** ADR-097 (Patient Identity Engine)  
**Do not invent a second EMPI service.**

## 1. Purpose

KUPID (Kiorex Universal Patient Identifier) is the opaque master identifier for a natural person inside the authorized EMPI identity domain. It is independent of national IDs, phones, emails, and user accounts.

## 2. Format

- Prefix: `kupid_`
- Body: 16 bytes CSPRNG → base64url (22 characters)
- Example shape: `kupid_<22-char-base64url>` (synthetic only in docs)
- Validation: `isKupid()` in `src/kupid.ts`

## 3. Properties

| Property | Requirement | Implementation |
|----------|-------------|----------------|
| Internally generated | Yes | `generateKupid()` |
| Globally unique in namespace | Caller persists uniqueness | Package does not own DB |
| Opaque / non-guessable | Yes | `randomBytes(16)` |
| No encoded demographics | Yes | No DOB/sex/NID in string |
| Stable; never reassigned | Policy | Merge retires ids; does not recycle |
| Compatible with merge lineage | Yes | `IdentityMergeRecord.retiredKupids` |

## 4. Exposure policy

| Audience | What they see |
|----------|----------------|
| EMPI / identity domain | Raw KUPID |
| Healthcare provider product APIs | Prefer pairwise `kxpl_` or Passport `kxpr_` |
| QR / Digital Health ID token | Opaque subject ref only (`kxhp1`); **never** raw national ID |
| Logs / analytics / AI | Never raw KUPID, NID, or phone |

## 5. Reconciliation with existing identifiers

See `EXECUTION_CHECKPOINT.md` naming table.  
**KUPID does not replace** local MRNs.  
**KUPID does not replace** Passport `sub`.  
**`kiorexPatientRef` remains** the pairwise Health Passport redeem identifier.

## 6. Persistence (product responsibility)

- Platform / identity vault owns master rows when connected mode is authorized.
- Each vertical stores `localPatientId` + optional `scopedPatientRef` / `kupid` link status.
- Standalone mode: local MRN authoritative; KUPID link may be `UNLINKED` / `PROVISIONAL`.

## 7. Tests

`kiorex-patient-identity/test/empi-foundation.test.ts` — generate, validate, pairwise `kxpl_`.
