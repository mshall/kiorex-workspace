# Laboratory programme: founder decisions needed

Date 30 Nov 2026. Each item says what blocks, my fail-safe default if you do not decide, and who else is needed. Nothing here has been decided by engineering.

| Id | Decision | Blocks | Default until decided |
|---|---|---|---|
| D-L01 | Lab verification policy for Egypt: which documents prove a lab (commercial register, MoH facility licence, accreditation body, director licence) and who approves. Counsel and QA input (NH-LB-024). | L-P0-2, marketplace listing | Nothing shows as "verified" or "accredited"; the field is free text labelled "claimed by the lab" |
| D-L02 | Egypt rules: tests that need a doctor's referral, whether patients may self-book them, home collection allowed list, retention periods, critical-result communication window | L-P0-3 | Restricted tests blocked for patient self-booking; home collection only for tests the lab marks eligible; retention keeps everything |
| D-L03 | Shared `verify.kiorex.com` for Rx and lab reports (host, DNS under ADR-059, who owns the status feed) | L-P1-6 | Lab verifies on its own host (`lab.kiorly.com/verify`); no shared portal |
| D-L04 | Does a lab order need a doctor signature from Egypt's licensed provider, or is a platform-attested order enough (same question as eRx trust levels) | L-P1-1 | Platform-attested, labelled as such, same as eRx |
| D-L05 | Participation switches: three independent per-tenant switches (marketplace, verification network, B2B referral). Confirm. | L-P0-3, L-P1-5 | Three switches, all off for new standalone tenants |
| D-L06 | Critical results: who is on the escalation chain, the acknowledgement window per test, telephone fallback owner (NH-LB-006) | L-P0-5 | Existing defaults (30 min, clinician then director then owner) stay; no change |
| D-L07 | Package names (Essentials, Professional, Enterprise vs the existing Lite, Pro, Chain) | L-98 | Keep Lite, Pro, Chain; nothing renamed |
| D-L08 | AI: which models and budget for lab agents; local-first or cloud | L-P1-8 | No AI feature enabled; deterministic rules only |
| D-L09 | FHIR version (R4 recommended for Egypt and GCC interoperability) and whether a partner exists to test with | L-P1-13 | R4 mapping documented, claimed as "mapping only, not conformance tested" |
| D-L10 | Report attestation key: approve a per-market signing key in KMS (cost: one KMS key per market, small) and rotation policy, replacing the HMAC secret | L-P0-1 hardening | HMAC with an environment secret; in production without the secret, reports are marked "hash only" and no attestation is claimed |
| D-L11 | Real PSP, WhatsApp Business and SMS providers for labs (go-live), analyzer models and a test instrument (NH-LB-010) | payments, WhatsApp, gateway validation | Mocks stay; nothing real is switched on |
| D-L12 | Counsel memo (NH-LB-014) so `kiorex.lab_bookings` can be unlocked | marketplace go-live | Flag stays launch-locked |
