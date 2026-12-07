# Execution checkpoint — Final Closure v3.0

**Started:** 2026-12-07  
**Current wave:** Wave 0 (discovery) → Wave 1 (P0 safeguards) in progress  
**Push/deploy:** NOT authorized by this programme alone  

## Wave status

| Wave | Status | Notes |
|------|--------|--------|
| 0 Discovery | IN_PROGRESS | Repo baselines captured; prior prompts located; traceability seed written |
| 1 Non-negotiable safeguards | IN_PROGRESS | Platform redeem trust + secret isolation (branch `feat/final-closure-w1-acq-security`, 6/6). Clinic invite CAS + durable audit (local `acquisition-invite.service`, unit green). |
| 2 Functional completion | NOT_STARTED | |
| 3 Vertical + shared platform | NOT_STARTED | |
| 4 Operational hardening | NOT_STARTED | |
| 5 Verification | NOT_STARTED | xp-222 suite must be re-run on RC SHAs |
| 6 Release candidate + pilot | NOT_STARTED | Enablement NO-GO until gates |

## Protected local WIP (do not discard)

- `kiorex-platform`: stash `final-closure-protect-cost-wip` (assistant cost-cap edits); untracked `assistant.cost-alerts.ts`; PR #10 landing/OG still open (`api` hang blocks merge)
- Untracked `reports/`, `_wt/`, `dist-*` across repos — ignore

## Next actions (priority)

1. Finish Wave 0 matrices (map D01–D20, R01–R12, E01–E50 rows into JSON).  
2. Commit/push platform P0 acquisition security only when founder authorizes push.  
3. Clinic invite concurrency + durable consent/audit transactional guarantee audit.  
4. Vertical acquisition adapters (Pharmacy/Lab/Rad/Dental/Nurse) — evaluate-only behind OFF flags.  
5. Do not enable flags; do not send real invitations.

## Evidence so far (this session)

- **P0 revalidated:** `POST .../redeem-preview` accepted client `signedIn` / `alreadyLinked` / `consentGranted` — **CONFIRMED** on `origin/main` tip `d6947d16`.  
- **P0 remediated (local branch):** redeem requires Passport user; consent from `ConsentRecord`; no `FIELD_ENCRYPTION_KEY` fallback for claim HMAC.  
- **Tests:** `npx jest --selectProjects unit --testPathPatterns=patient-acquisition` → 2 suites / 6 tests PASS.  
- **P0 Clinic invite CAS:** `act` / `mintAndQueue` use `updateMany` with expected `state` + audit in same transaction; silent audit swallow removed.  
- **Tests:** `node --test apps/api/src/patients/acquisition-invite.node.test.ts` PASS.
