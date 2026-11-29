# ADR-073: PACS and DICOM abstraction, Orthanc and OHIF as candidates

Status: Proposed (30 Nov 2026).

**Decision.**
1. The engine talks to imaging archives only through `PacsAdapter` (`pacs.ts`): `supports` lists operations honestly (C-STORE, C-FIND, C-MOVE, MWL, MPPS, QIDO-RS, WADO-RS, STOW-RS); anything not listed is unsupported, never assumed. Pixel data never enters PostgreSQL; the database holds references, hashes and metadata. Adapters: Kiorly-managed (Orthanc candidate), provider-managed PACS, manual upload.
2. Ingest verifies a SHA-256 before the archive, treats a repeated identical instance as success (safe retry), and rejects the same SOP Instance UID with different content. Study reconciliation by accession number never auto-merges a patient mismatch; it raises the examination identity hold.
3. **Candidates, checked 30 Nov 2026 by web search, to be re-verified before any selection** (a second source was not found for the newest Orthanc number): Orthanc is GPL-3.0-or-later (project citation file), latest listed stable 1.13.x; an INCIBE advisory (10 Apr 2026) covers multiple high-severity CVEs up to 1.12.10, so any version below the patched line is excluded. GPL means Orthanc runs as a separate service reached over network APIs and is not linked into Kiorly code. OHIF Viewer is MIT and its own FAQ states it is NOT FDA cleared or CE marked; its current release line could not be confirmed. Therefore the viewer is "not for diagnostic use" until FD-R04 is decided.
4. No PACS or DICOM port is exposed to the public internet: sites reach Kiorly through the outbound-only Edge Gateway or a private endpoint; viewer access uses short-lived, study-scoped tokens issued by the engine after an authorization check.
5. Only a SIMULATOR exists today (`SimulatedPacs`). No real device or real PACS has been tested; matrix status for every integration is NOT_VALIDATED.

**Consequences.** Cloud and region choices (Huawei Cloud for Egypt, AWS for UAE) stay behind object-storage and key-management abstractions; storage cost is a founder decision (FD-R10).
