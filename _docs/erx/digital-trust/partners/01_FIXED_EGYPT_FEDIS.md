# Partner package: Fixed Egypt / FEDIS

Date 12 Dec 2026. Spec section 54. Technical and commercial integration requirements, prepared by Kiorly. Draft for founder review before anything is sent.

> **Status statement.** Fixed Egypt / FEDIS has **not** approved, endorsed, partnered with, contracted with or been contacted by Kiorly. Nothing in this package is an agreement, a claim of compatibility, or a claim that any product of Kiorly is approved by any authority. Every statement about this organisation is UNVERIFIED until an official document is read and recorded in `../03_EXTERNAL_DEPENDENCY_REGISTER.md` (rows: X-01, X-03, X-04, X-05, X-20). Open questions are listed in section 22.

**About the organisation (UNVERIFIED).** Named in the founder mandate as a candidate digital trust provider. Kiorly has not verified what the organisation or the name FEDIS refers to, its licence status, or its services. The description of the organisation is deliberately left empty until an official document is read.

The 22 headings below follow the list in spec section 54 (the spec text says "20" informally; 22 items are listed and all are covered). Where Kiorly cannot know the answer, the section asks the organisation to supply it and says so.

## 1. Kiorly platform overview

Kiorly is a healthcare platform: Kiorly Clinic (visits, prescriptions), Kiorly Pharmacy (intake, validation, dispensing), a marketplace platform (patient vault, event relay, pharmacy orders), staff and patient apps, and shared engines for digital trust, country policy and clinical safety. One brand, Kiorly (and Kiorly for Business). Egypt is the first market; Saudi Arabia and the UAE are architectural placeholders with every value unverified. Everything described here is built against mock providers and synthetic data; no production system, real certificate, real patient data or government endpoint is involved. Repository documentation: `_docs/erx/digital-trust/`.

## 2. Intended healthcare use case

A licensed doctor prepares a prescription in Kiorly Clinic and signs it as themselves; the patient receives it, chooses a pharmacy and consents to sharing; the pharmacist verifies and dispenses against a single entitlement ledger so no two pharmacies can over-dispense; revocation, cancellation, expiry and replacement are visible to everyone who needs to know; every step leaves audit evidence. AI never signs, prescribes, substitutes or dispenses.

## 3. Proposed integration architecture

Kiorly talks to a provider or authority only through a port, never directly from product code. For signing the port is `DigitalTrustProvider` (16 operations) behind a router, a circuit breaker with tenant-scoped idempotency, and a verifier that decides whether evidence is acceptable. For national systems the port is a mock-able national gateway with 11 operations, each answering UNAVAILABLE until a written agreement exists. Diagrams: `../architecture/01_C4_DIAGRAMS.md` and `../architecture/03_SEQUENCE_DIAGRAMS.md`.

## 4. Required APIs

UNVERIFIED. Kiorly cannot list the provider's APIs because no official documentation has been received (register X-01, X-02). Kiorly's port needs, at minimum and as a request not as a known fact: start a signing transaction for a document hash, poll or receive the outcome, fetch the signed evidence, check certificate status, validate a signature, request a timestamp, and manage the doctor's certificate lifecycle. Please send the real API reference and tell us which of these exist.

## 5. Required SDKs

UNVERIFIED. Kiorly builds in TypeScript (Node 24). Please state which SDKs, if any, exist, their licences and whether a plain HTTPS interface is available. Kiorly adds no SDK until its licence, size and supply-chain review are done.

## 6. Sandbox requirements

Kiorly requires a sandbox that behaves like production for: certificate enrolment, remote signing approval by the doctor, timestamping, revocation and failure cases (timeout, lost response, revoked, expired, untrusted chain). Please state how credentials are issued, rate limits, data retention in the sandbox and whether test certificates are clearly marked non-production. Until a sandbox is supplied and checked the provider stays `NOT_CONFIGURED`; the mock is used.

## 7. Authentication requirements

UNVERIFIED. Kiorly needs to know how the provider authenticates Kiorly (for example client credentials, mutual TLS or signed requests) and how callbacks are authenticated. Kiorly will hold secrets only in its secret store, never in source or documents. No scheme is assumed.

## 8. Doctor identity verification requirements

Kiorly does not verify a doctor's identity for certificate purposes; the provider or its registration authority must. Kiorly will pass the doctor's licence evidence and receive confirmation. Please state who performs identity verification, which documents are accepted, whether it is in person or remote, and how long it takes. The doctor's Kiorly account is linked to the certificate only after the provider confirms ownership.

## 9. Digital certificate enrolment process

Kiorly models enrolment states (not enrolled, requested, identity pending, active, suspended, revoked, expired). Please describe the enrolment process, fees, time, who holds the private key and what the doctor must do. Kiorly refuses to sign with a certificate whose ownership the provider has not confirmed.

## 10. Remote signing requirements

Kiorly's session model binds each signature to one document hash, one session, one doctor and a single-use nonce, with a short expiry and step-up authentication of the doctor. Please state whether remote signing under the doctor's sole control is offered, how the doctor approves each signature (device, biometric, PIN), and how the result is returned.

## 11. Organisation seal requirements

Kiorly treats an organisation seal as a different assurance from a personal signature: it never satisfies a personal-signature requirement. Please state whether seals for clinics and pharmacies exist, how they are authorised and who may use them.

## 12. Timestamping requirements

UNVERIFIED. Kiorly needs a trusted timestamp bound to each signature. Please state whether an RFC 3161 style service or equivalent is offered, its accuracy, availability and cost.

## 13. Long-term validation capabilities

UNVERIFIED. Kiorly keeps prescriptions for a long retention period (the signing runbook uses 10 years). Please state whether long-term validation, archive timestamps or re-signing are offered and how a verifier checks an old signature after the certificate has expired.

## 14. Certificate renewal and revocation

Please describe renewal, suspension and revocation, and how revocation is published (status service, list, push). Kiorly shows a prescription whose doctor certificate was revoked as REVOKED only according to policy; the verifier lattice never upgrades an unknown revocation status to valid.

## 15. Data residency requirements

Kiorly's default is deny for cross-border transfer of health or identity data. Please state where keys, logs and personal data are stored and processed and whether any leave Egypt. The document hash sent for signing contains no clinical content; please confirm what is sent and retained.

## 16. Expected commercial pricing information

Kiorly has no pricing information for this provider and makes no pricing promise to the provider, doctors, clinics or patients. Please provide a written price list covering certificate issue and renewal, per-signature fees, timestamps, sandbox, support and volume tiers, with validity dates. The router carries cost as a field only.

## 17. Enterprise support

UNVERIFIED. Please describe enterprise support: hours, languages (Arabic and English), escalation path, named contacts, change notices, incident communication.

## 18. SLA requirements

Please state availability and latency targets, maintenance windows, credits and incident notification times. Kiorly proposes its own SLOs only as PROPOSED and UNVERIFIED until a load test; they are not offered to the provider as commitments.

## 19. Production onboarding process

Kiorly's provider lifecycle is NOT_CONFIGURED, SANDBOX_CONFIGURED, SANDBOX_VERIFIED, SECURITY_REVIEWED, COMMERCIALLY_APPROVED, PRODUCTION_READY, PRODUCTION_ENABLED, with maker-checker approval at each step and no skipping. Please describe your production onboarding steps and lead times so they can be mapped to these states. Production credentials are applied by a human, never by an agent.

## 20. Required legal agreements

Not drafted. Likely needed, for counsel to confirm: a service agreement, a data processing agreement, liability and indemnity terms, and acceptable-use and audit terms. Kiorly has signed nothing.

## 21. Required regulatory approvals

UNVERIFIED. Which approvals apply to the provider and to Kiorly as a relying party (for example evidence of the provider's licence from the competent authority, and any approval needed for use in healthcare) is an open legal question (register X-03, X-07). Nothing in Kiorly says a signature is legally valid.

## 22. Outstanding questions

1. What exactly are Fixed Egypt and FEDIS, and which of their services apply to signing documents for healthcare?
2. Are they currently licensed or recognised by the competent Egyptian authority? Please supply evidence.
3. Which certificate classes are offered to doctors, and are they accepted for prescriptions?
4. Is remote signing under the doctor's sole control offered?
5. Is there a sandbox, and what is the process to obtain it?
6. Price list, SLA, support, agreements.

General: please also tell us anything we have not asked that we must know before a first technical conversation.

---
Prepared for: founder review. Do not send until the founder has approved the content and the channel. Contains no secrets, no pricing promises, no vendor assets and no security findings, because the repository is public.
