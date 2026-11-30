# ADR-098: Radiology PACS over DICOMweb and Google Drive export

**Status: Accepted for engineering (1 Dec 2026). Nothing is deployed; both integrations are off by default per organisation (launch-locked flags).**

## Context

ADR-073 fixed the vendor-neutral `PacsAdapter` port and named Orthanc and OHIF as candidates. Until now the only real adapter was an Orthanc REST client verified against an in-process fake, and Google Drive sync was blocked (B-1). The founder asked for a real PACS integration (DICOMweb, viewer launch, report attach-back, modality worklist/MPPS design) tested against a real local Orthanc, and a Drive export to the tenant's own Drive with consent, least privilege and a clear way out.

## Decision

1. **DICOMweb is the PACS protocol** (QIDO-RS, WADO-RS, STOW-RS over HTTPS). It is implemented once (`packages/adapters/src/dicomweb.ts`) and works against any conformant archive: Orthanc today, dcm4chee, a cloud DICOMweb gateway or a Huawei/on-premise PACS later. The older Orthanc REST adapter stays for compatibility.
2. **Per-tenant configuration holds references, never secrets.** `pacs_connections.config` has URLs, TLS settings and `secret://name` or `env:KX_SECRET_NAME` references. Values live in a `SecretStore` port. Default implementation: AES-256-GCM blobs in Postgres bound to the tenant and name (AAD), key from `RM_SECRETS_KEY`; production swaps in KMS-backed stores (AWS on the test environment, Huawei DEW/CSMS for Egypt) behind the same interface. Env references are limited to the `KX_SECRET_` prefix so a tenant admin cannot aim a credential at server secrets.
3. **Fail closed, never fall back silently.** A tenant that enabled its PACS and whose connection is broken gets an error, not the simulated default.
4. **SSRF and TLS policy in the client:** HTTPS only (loopback HTTP only when the deployment allows it), TLS always verified, optional pinned CA and client certificate (mTLS), link-local and cloud-metadata ranges refused after DNS resolution, optional deployment host allow-list, hard timeout, response size cap.
5. **PHI never in logs, URLs or errors.** The logger has a closed field set (`op`, `status`, `code`, `ms`); errors never carry response bodies; the viewer URL carries only DICOM UIDs and a short-lived token in the URL fragment. A DICOMweb read-only proxy lets the browser viewer reach one study with a five-minute token while credentials stay server-side.
6. **Report attach-back is a DICOM Basic Text SR** (UTF-8, Arabic preserved) stored into the same study through STOW-RS, from the released and sealed report version only, idempotent per version, queued in the release transaction and sent by a worker with backoff and dead-letter. An Encapsulated PDF builder exists for when the sealed PDF renderer lands.
7. **MWL and MPPS: builders here, network SCP at the edge** (ADR-069). `buildWorklistItem` renders a worklist item; it was served by the Orthanc worklist plugin and returned by a real DICOM C-FIND (Orthanc as SCU). `mppsToExamEvent` maps MPPS to exam events (unit-tested only: Orthanc has no MPPS SCP). Nothing here claims validation against a real modality.
8. **Google Drive uses OAuth 2.0 code flow with PKCE and the single scope `drive.file`.** The client verifies that the granted scope is exactly that, so a wider grant is refused. Consequence accepted: the app creates its own folder ("Kiorly Radiology exports"); it cannot be pointed at an existing folder. Tokens are stored encrypted by reference; the refresh token never reaches an API response, a log or an audit row.
9. **Consent and exit are first-class.** Connect requires the current consent version accepted explicitly (recorded with who and when). Disconnect revokes at Google (best effort), deletes the token, cancels queued exports and audits it; exported files stay in the tenant's Drive. A new connection needs a new consent.
10. **Exports are a queue**: resumable upload with persisted session and offset, `appProperties.kxExportId` so a lost response never duplicates a file, retry with exponential backoff (honouring Retry-After), immediate dead-letter on non-retryable failures (quota, permission), requeue by an admin, lease expiry for crashed workers, pause on lost authorisation.
11. **Deployment test mode:** `RM_DRIVE_MODE=off|mock|real`. `mock` starts an in-process mock Drive/OAuth server (auto-consent); `real` needs the founder-provided client id and secret as `KX_SECRET_GOOGLE_CLIENT_ID/SECRET` and a registered redirect URI, otherwise every connect answers `DRIVE_NOT_CONFIGURED`.

## Alternatives

- Orthanc REST only: ties us to one vendor; rejected. dcm4che/C-STORE in the cloud API: DICOM network protocols belong at the edge.
- Secrets in the configuration row, or a fully trusted env lookup: rejected (leak and confused-deputy risk).
- Broader Drive scope to let users pick existing folders: rejected (least privilege); a Google Picker flow can be added later without widening the scope.
- Sending export bytes through the outbox: rejected (PHI duplication); the worker rebuilds the payload from the source at upload time.

## Consequences

Additive migration `004_pacs_drive_integrations.sql`; two launch-locked flags (`radiology.pacs.dicomweb`, `radiology.drive_sync`); manifest integration statuses stay `NOT_VALIDATED` (the existing conformance test forbids a manifest from claiming more; status moves only through the evidence process). The evidence so far: DICOMweb, report attach-back, viewer URL, TLS/mTLS and a C-FIND worklist query ran against a real Orthanc 1.13.1 container with its OHIF plugin; Drive ran against the mock server only. `google-drive-export` is added as an integration entry, also `NOT_VALIDATED`. Real vendor PACS, real modalities and the real Google OAuth client still need the evidence process before any `HARDWARE_VALIDATED` or production claim. See `_docs/radiology/RAD_PACS_DRIVE_INTEGRATION.md`.
