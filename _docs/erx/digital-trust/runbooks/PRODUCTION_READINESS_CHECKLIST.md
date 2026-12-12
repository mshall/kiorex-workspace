# Production readiness checklist

Date 12 Dec 2026. Spec section 53. **Nothing is production ready.** Every row below is OPEN unless it cites evidence. A box is ticked only with a link to the evidence (document, record, test run). "Production" means a real clinic, real patients, real keys; none of that is in scope of this programme. Gates A to F are defined in `../04_RELEASE_GATES_AND_ROLLOUT.md`; blockers live in `../03_EXTERNAL_DEPENDENCY_REGISTER.md`.

Use per capability and per organisation: copy this list into the pilot record, fill it, and have a second person approve it.

## Gate A: engineering
- [ ] CI green on every touched repo; typecheck, unit, integration where relevant (evidence: run links)
- [ ] Migrations additive, tested from a pre-feature dump, reversible by flag
- [ ] Scenario matrix 1 to 40 green or documented-blocked (WP11, PLANNED)
- [ ] Performance run against the proposed SLOs (SLOs are PROPOSED, UNVERIFIED until then)
- [ ] All flags verified OFF by default in each environment; kill switch tested (new signing and dispensing blocked, reads unaffected)
- [ ] Contracts published and consumers pinned (contracts publish is deferred today)

## Gate B: security and privacy
- [ ] Threat model rows each have an owner and a test or an accepted-risk record (`../security/threat-model.md`)
- [ ] Security review done by a person other than the author; no open critical findings (findings stay in the private tracker, not in public repos)
- [ ] Key custody decision recorded (register X-06, X-18); no personal-signature key held by Kiorly
- [ ] Step-up authentication for doctors chosen and tested (NEEDS_HUMAN)
- [ ] Privacy impact assessment inputs reviewed by counsel or DPO (register X-08)
- [ ] No clinical content in events, notices, logs, analytics; checked by test
- [ ] Cross-border transfer default deny confirmed

## Gate C: clinical
- [ ] Each safety rule set reviewed by a named qualified clinician or clinical pharmacist; status no longer UNREVIEWED or SYNTHETIC (register X-12)
- [ ] Medication classes present in the dataset; unknown class denied (register X-09)
- [ ] Controlled and restricted medicines list obtained (register X-13)
- [ ] Doctor and pharmacist workflows accepted by pilot users

## Gate D: regulatory
- [ ] Written legal opinion on signature validity for prescriptions per drug class (register X-07)
- [ ] Trust provider eligibility evidenced (register X-03)
- [ ] Fulfilment, delivery and telemedicine rules confirmed (register X-14, X-15)
- [ ] Policy document for the country validated by counsel (`legalValidation` VALIDATED) and approved by a second person
- [ ] Public wording reviewed: no claim of approval by any authority or provider

## Gate E: external integration (only for the modes that need it)
- [ ] Official provider documentation, sandbox verified, agreement signed, production credentials issued (register X-01 to X-06)
- [ ] Provider lifecycle reached PRODUCTION_READY by maker-checker
- [ ] National gateway agreement per operation, if mode E (register X-10)

## Gate F: operational
- [ ] Runbooks exercised in a tabletop (`OPERATIONS_RUNBOOKS.md`)
- [ ] Incident response contacts and roles named (`INCIDENT_RESPONSE.md`)
- [ ] Disaster recovery restore tested with evidence (`DISASTER_RECOVERY.md`)
- [ ] Monitoring and alerts for the 17 e-Rx metrics live and on-call assigned
- [ ] Support trained; doctor, pharmacist and patient guides issued
- [ ] Pilot partners signed and trained (register X-19)
- [ ] Rollback rehearsed

## Sign-off

| Gate | Evidence link | Reviewer | Second approver | Date |
|---|---|---|---|---|
| A | | | | |
| B | | | | |
| C | | | | |
| D | | | | |
| E | | | | |
| F | | | | |
