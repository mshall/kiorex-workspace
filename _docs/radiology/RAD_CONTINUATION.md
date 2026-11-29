# Radiology programme: continuation file

Updated 30 Nov 2026. Read this first when resuming.

## State
- Stage 1 done: gap analysis, backlog, founder decisions, ADR-070..073, how-to guide, KVF and the radiology domain core with tests (14 + 29 passing, tsc clean).
- Repo `kiorex-v2/kiorly-radiology` is a local git repo (branch main), NOT pushed; workspace `.gitignore` lists it like the other product repos.
- Docs live in the workspace repo `_docs/radiology/` and `_docs/adr/ADR-070..073`.

## Next (in order)
1. Founder: FD-R01 (GitHub repo), FD-R04, FD-R05, FD-R02, FD-R03 (see RAD_FOUNDER_DECISIONS.md).
2. R-P0-2 persistence and API in `kiorly-radiology/apps/api` (copy the Lab module layout; do not edit Lab files). First slice: Prisma schema for tenant, organization, branch, department, referral, booking, exam, report version; services that call the domain package; Postgres exclusion constraint for equipment slots; outbox.
3. R-P0-4 contract event `RadiologyReferralIssued` in `kiorex-contracts` (additive minor) after the eRx P1 agent's contract release; pull and rebase first.
4. R-P0-5 local Orthanc container with public test data, after re-verifying version, licence and CVE status.

## Blockers
- B-1 Google Drive documentation sync (spec section 29): no Drive write was attempted or made; the repo copy is the only copy. Nothing is claimed as published.
- B-2 Real equipment, real PACS, clinical staff acceptance, regulatory and privacy assessment per country: external; matrix stays NOT_VALIDATED.

## Coordination notes
- Lab session owns `kiorly-lab/**` and the Lab gateway core (L-P1-4); radiology reuses, does not fork. No Lab, Pharmacy, Clinic or Kiorex code was changed in stage 1.
- kiorex-erx-core (untracked at workspace root) belongs to the eRx work; untouched.

## Verification commands
`cd kiorly-radiology && npm test` (expects 14 + 29 pass).
