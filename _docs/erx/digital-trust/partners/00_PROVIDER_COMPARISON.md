# Digital trust provider comparison (criteria table only)

Date 12 Dec 2026. Spec section 53. **Every provider cell is UNVERIFIED.** No official document, sandbox, price list or agreement has been read or received for any provider below, so no cell records a capability, a certificate class, a price or a status. A cell changes only when a row in `../03_EXTERNAL_DEPENDENCY_REGISTER.md` shows the evidence (document title, version, date, where kept) and a second person has checked it.

Providers are named only because the founder mandate or the dependency register names them as candidates. Naming is not a statement that any of them is licensed, approved, partnered or suitable. The licensed list is itself an open item (register X-03). The mock provider is the only provider that exists in code.

## How to use

1. Send the matching partner package (`01_` to `03_` in this folder) and ask the provider to answer the criteria in writing.
2. Record each answer with its source document. Mark VERIFIED only after reading the official document.
3. Compare only VERIFIED cells. Keep UNVERIFIED cells visibly unfilled.

Legend: UNVERIFIED = nothing read or received.

| # | Criterion | Why it matters | Fixed Egypt / FEDIS | Egypt Trust | Other Egyptian TSPs (to be identified) | Mock (code only) |
|---|---|---|---|---|---|---|
| 1 | Currently licensed or recognised by the competent Egyptian authority, with evidence | gates any real use (register X-03) | UNVERIFIED | UNVERIFIED | UNVERIFIED | not applicable |
| 2 | Certificate classes available for natural persons (doctors) | a personal signature needs a person certificate | UNVERIFIED | UNVERIFIED | UNVERIFIED | MOCK-NONPROD only, never qualified |
| 3 | Organisation seal certificates | clinic or pharmacy seal, never a personal signature | UNVERIFIED | UNVERIFIED | UNVERIFIED | mock |
| 4 | Remote (server-side) signing with sole control by the doctor | no token in the clinic; doctor approves each signature | UNVERIFIED | UNVERIFIED | UNVERIFIED | simulated |
| 5 | Local token or smart card signing | fallback; clinic hardware burden | UNVERIFIED | UNVERIFIED | UNVERIFIED | no |
| 6 | Doctor identity verification method and who performs it | licence and national identity checks | UNVERIFIED | UNVERIFIED | UNVERIFIED | none |
| 7 | Certificate enrolment process and time to issue | onboarding plan | UNVERIFIED | UNVERIFIED | UNVERIFIED | simulated |
| 8 | Certificate renewal, suspension, revocation and how revocation is signalled | prescription validity after revocation | UNVERIFIED | UNVERIFIED | UNVERIFIED | `#revoked` switch |
| 9 | Authentication to the provider API (scheme) | integration design | UNVERIFIED | UNVERIFIED | UNVERIFIED | HMAC-signed mock webhooks |
| 10 | API style, documentation availability, SDKs and languages | build effort | UNVERIFIED | UNVERIFIED | UNVERIFIED | `DigitalTrustProvider` port |
| 11 | Sandbox availability, credentials process, fidelity to production | `SANDBOX_CONFIGURED` | UNVERIFIED | UNVERIFIED | UNVERIFIED | built in |
| 12 | Signature formats and profile levels | document rendering and verification | UNVERIFIED | UNVERIFIED | UNVERIFIED | detached statement only |
| 13 | Trusted timestamps (RFC 3161 or equivalent) | proof of signing time | UNVERIFIED | UNVERIFIED | UNVERIFIED | mock timestamp authority |
| 14 | Long-term validation and archive timestamping | retention of 10 years in the signing runbook | UNVERIFIED | UNVERIFIED | UNVERIFIED | no |
| 15 | Revocation checking interfaces (OCSP, CRL) | verifier lattice input | UNVERIFIED | UNVERIFIED | UNVERIFIED | mock checker |
| 16 | Verification service for third parties and public verification | pharmacist and public checks | UNVERIFIED | UNVERIFIED | UNVERIFIED | `verifyEvidence` |
| 17 | Webhook or callback delivery, retries, callback signing | session completion | UNVERIFIED | UNVERIFIED | UNVERIFIED | signed mock webhooks |
| 18 | Idempotency and lost-response handling | `UNKNOWN_OUTCOME` reconciliation | UNVERIFIED | UNVERIFIED | UNVERIFIED | `#lostresponse` switch |
| 19 | Data residency and hosting location of keys and logs | Egypt-first residency | UNVERIFIED | UNVERIFIED | UNVERIFIED | not applicable |
| 20 | Key custody (HSM, who holds keys) | Kiorly holds no key for personal signatures | UNVERIFIED | UNVERIFIED | UNVERIFIED | none |
| 21 | Availability SLA, support hours and escalation path | clinic operations | UNVERIFIED | UNVERIFIED | UNVERIFIED | none |
| 22 | Audit log access and retention | incident evidence | UNVERIFIED | UNVERIFIED | UNVERIFIED | engine history |
| 23 | Commercial model: price per signature, certificate and setup | cost fields in router; Kiorly makes no price promise | UNVERIFIED | UNVERIFIED | UNVERIFIED | free |
| 24 | Legal agreements required (service, data processing, liability) | counsel review | UNVERIFIED | UNVERIFIED | UNVERIFIED | none |
| 25 | Regulatory standing of the resulting signature for prescriptions per drug class | legal opinion, register X-07 | UNVERIFIED | UNVERIFIED | UNVERIFIED | `legalValidity: NOT_ASSESSED` |
| 26 | Arabic and English certificate and signature display | render rules EN/AR | UNVERIFIED | UNVERIFIED | UNVERIFIED | mock |
| 27 | Exit and portability | failover never changes identity | UNVERIFIED | UNVERIFIED | UNVERIFIED | not applicable |

Failover note: switching provider changes the doctor's certificate, so routing returns `ENROLMENT_REQUIRED` rather than silently signing with another identity.
