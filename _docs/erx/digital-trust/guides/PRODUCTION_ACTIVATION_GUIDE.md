# Production activation guide

Date 12 Dec 2026. Spec section 53. **Nothing in this guide can be run today.** It states the order and the evidence needed to switch capabilities on for one organisation in one country, so that nobody turns anything on early. Production, real keys, real patient data and government endpoints are outside this programme; a human with authority performs each step. Flags are per organisation and per scope, never global.

## Preconditions (all must have evidence; see `../runbooks/PRODUCTION_READINESS_CHECKLIST.md`)
Gates A to F that apply to the chosen operating mode (`../04_RELEASE_GATES_AND_ROLLOUT.md`): mode A needs A to D; mode B adds E; mode C adds F; mode D needs fulfilment-model approval and delivery policy; mode E needs a national agreement.

## Order for one organisation
1. **Policy.** Country policy document for the country is legally validated and approved by a second person; the organisation is pinned to a version.
2. **Mode A first.** Structured prescriptions, approved print wording, audit. Verify public wording contains no approval claim.
3. **Provider (mode B).** Production-kind provider reaches `PRODUCTION_READY` by maker-checker, then `PRODUCTION_ENABLED` for the organisation. Production credentials are applied by a human through the secret store; no agent holds them.
4. **Doctors.** Each doctor completes enrolment with the provider and is activated only after the provider confirms certificate ownership. Start with named pilot doctors.
5. **Signing flag** for the organisation: `ERX_DOCTOR_SIGNING` then the signing requirement in policy. Observe metrics and sessions for a pilot period.
6. **Verification.** Public and professional verification enabled; check the eight verdicts against fixtures and a handful of live synthetic-free cases agreed by counsel.
7. **Pharmacies (mode C).** Connect pilot pharmacies; entitlement ledger on; one at a time; confirm concurrency behaviour.
8. **Fulfilment (mode D).** Only after the fulfilment model is approved; delivery stays off for controlled and restricted classes.
9. **Mode E.** Only with a written national agreement and verified documentation, per operation.

## For every step
- Written go decision from the owner of the gate, with evidence links.
- Kill switch tested immediately before.
- Monitoring and on-call confirmed.
- Rollback plan: flag off for the organisation; reads and history remain.
- Record: who, when, what version of policy and software.

## Never
Never enable a flag globally; never enable a capability because a sandbox works; never describe a provider or authority as approved without a written document; never re-use a sandbox credential or mock provider in production.
