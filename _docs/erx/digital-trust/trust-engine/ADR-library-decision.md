# ADR (proposed, OPEN): signature library for real PAdES, X.509, OCSP and RFC 3161

Status: **OPEN**. Nothing here is decided and no library is added by WP1.

Context: spec section 6 forbids custom cryptographic algorithms and raw private keys in apps, logs, config or repos. The engine defines provider-independent ports (`CertificateValidator`, `SignatureValidator`, `TimestampAuthority`, `RevocationChecker`, `TrustAnchorStore`) with MOCK implementations that use only `node:crypto` HMAC-SHA256 with a public fixed test key for deterministic fixtures. They prove nothing about real certificates.

Decision needed (human, with security review): which vetted component backs the real ports, for example a maintained X.509/CMS/PAdES library, a trust-service provider's own validation API, or an EU DSS-style validator behind a service. Candidates are not evaluated here and no capability is assumed.

Criteria: maintained and audited; runs without exporting keys (remote signing through the provider); supports PAdES B-T/B-LT/B-LTA verification; RFC 3161 and OCSP/CRL; algorithm agility; licence compatible with a public workspace repo (no vendor assets in public repos); runs in the Platform/Clinic runtime without native build risk.

Until decided: real adapters stay `NOT_CONFIGURED`; PAdES generation happens only through a provider or library after sandbox verification; `SignatureFormat` already lists PAdES B-T/B-LT/B-LTA values so evidence is forward compatible. Register row: add to `03_EXTERNAL_DEPENDENCY_REGISTER.md` (NEEDS_HUMAN).
