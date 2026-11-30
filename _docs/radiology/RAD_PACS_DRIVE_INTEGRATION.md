# Radiology: PACS (DICOMweb) and Google Drive export

Built 1 Dec 2026 (decision record: ADR-098). Code: `kiorly-radiology/packages/adapters` (protocol clients), `kiorly-radiology/apps/api` (`pacs-integration.ts`, `drive-integration.ts`, `secret-store.ts`, migration `004_pacs_drive_integrations.sql`), `kiorly-radiology/apps/web/public/integrations.js` (admin screens). Nothing is deployed. Both integrations are **off by default**: two launch-locked flags per organisation (`radiology.pacs.dicomweb`, `radiology.drive_sync`) that need gate evidence to enable, and the Drive deployment mode is `off` unless set.

## 1. Architecture

```mermaid
flowchart LR
  subgraph Browser["Admin and radiologist browser (EN/AR, RTL, light/dark)"]
    UI["Integrations workspace\n(no secret ever shown)"]
    OHIF["Viewer (OHIF-style)"]
  end
  subgraph API["kiorly-radiology API"]
    CFG["Config + consent + audit\n(flag gated, RLS per tenant)"]
    SEC[("SecretStore port\nAES-256-GCM blobs in Postgres\nKMS-backed in production")]
    PX["DICOMweb read-only proxy\n(5 min study token)"]
    Q[("Queues\npacs_attachments\ndrive_exports")]
    W["Workers: pacsTick, driveTick\nbackoff, lease, dead-letter"]
  end
  subgraph Edge["Clinic network / Edge Gateway (ADR-069)"]
    MOD["Modality"]
    MWL["MWL + MPPS SCP"]
  end
  PACS[("PACS\nDICOMweb: QIDO / WADO / STOW")]
  GD[("Tenant's Google Drive\nscope drive.file")]
  UI --> CFG --> SEC
  OHIF -->|"Bearer study token"| PX -->|"HTTPS, TLS verified, optional mTLS"| PACS
  MOD -->|"C-STORE"| PACS
  MWL -.->|"worklist items, MPPS messages"| CFG
  CFG --> Q --> W
  W -->|"STOW: report as DICOM SR"| PACS
  W -->|"resumable upload"| GD
  W --> SEC
```

Cloud-agnostic: only HTTPS to the tenant's own PACS and to Google; Postgres for state. The `SecretStore` port is the only place that would change between AWS (test) and Huawei (Egypt launch).

## 2. PACS integration

### Configuration (per tenant, `PUT /v1/integrations/pacs`, permission `radiology.admin`)

```json
{
  "config": {
    "baseUrl": "https://pacs.clinic.example/dicom-web",
    "auth": { "type": "basic", "usernameRef": "secret://pacs-user", "passwordRef": "secret://pacs-password" },
    "tls": { "caRef": "secret://pacs-ca", "clientCertRef": "secret://kx-client-cert", "clientKeyRef": "secret://kx-client-key" },
    "timeoutMs": 15000,
    "viewer": { "urlTemplate": "https://viewer.clinic.example/viewer?StudyInstanceUIDs={studyUid}#token={token}" },
    "worklist": { "calledAet": "KXMWL", "callingAet": "KXGW", "host": "10.0.0.5", "port": 11112 }
  },
  "settings": { "autoAttachReports": true },
  "enabled": true
}
```

Rules enforced on save (and tested): HTTPS (loopback HTTP only if the deployment sets `RM_PACS_ALLOW_LOOPBACK_HTTP=true`); no credentials, query or fragment in the URL; every credential and TLS field must be a **reference** (`secret://name` of this tenant, or `env:KX_SECRET_NAME`); `none` auth only on loopback or with a client certificate; link-local and cloud-metadata addresses refused (also after DNS resolution); optional deployment allow-list `RM_PACS_ALLOWED_HOSTS`; enabling checks that every reference resolves and the flag is on. Secrets are stored with `PUT /v1/integrations/secrets/:name` (write-only; list returns names only; the blob is AES-256-GCM with tenant and name as authenticated data, key `RM_SECRETS_KEY`).

### Flows

```mermaid
sequenceDiagram
  autonumber
  participant M as Modality
  participant P as PACS (DICOMweb)
  participant A as Kiorly API
  participant R as Radiologist browser
  participant V as Viewer (OHIF)
  M->>P: C-STORE images (accession from the worklist)
  R->>A: POST /exams/:id/pacs/sync
  A->>P: QIDO-RS studies?AccessionNumber=
  A->>A: reconcile patient + accession (STUDY_HOLD on mismatch)
  A-->>R: study linked, exam IMAGES_RECEIVED
  R->>A: POST /exams/:id/viewer-launch
  A-->>R: viewer URL (UIDs + token in fragment), dicomwebRoot
  R->>V: open URL
  V->>A: GET /v1/dicomweb/studies/{uid}/... (Bearer study token)
  A->>P: same GET with server-held credentials
  Note over R,A: radiologist signs, releases the report
  A->>A: queue attach-back (same transaction as release)
  A->>P: STOW-RS Basic Text SR into the same study
```

- **Study link**: `GET /v1/exams/:id/study` (stored link plus live series/instance counts from the archive). **Pull sync**: `POST /v1/exams/:id/pacs/sync`. A hung or down archive moves the exam to `TRANSFER_FAILED` (retry transfer), as the existing push ingest does. A patient mismatch holds the study; nothing merges automatically.
- **Push ingest** (`ingestStudy`, manual upload) uses the same per-tenant adapter when the flag and connection are on; otherwise the deployment default.
- **Viewer launch** `POST /v1/exams/:id/viewer-launch`: requires a MATCHED study. The URL contains only the Study Instance UID, the token goes in the fragment (never sent to a server log). The token is the existing image-access token (HMAC, 5 minutes, one study, one user). The proxy accepts `GET` only, only paths under that study (`metadata`, `series`, `instances`, `frames`, `rendered`, `thumbnail`), and refuses anything else with 403. The viewer is labelled "preview, not for diagnostic use" until the FD-R04 evidence exists.
- **Report attach-back** `POST /v1/reports/:id/attach-to-pacs` or automatic on release: a **DICOM Basic Text SR** (UTF-8, so Arabic is preserved; technique, findings, impression, seal hash, verified flag) stored in a new series of the **same study**, taking patient and study attributes from the archive itself so they match the images. Only a RELEASED, seal-verified version; idempotent per version; failures are retried with backoff (30 s doubling to 1 h, 8 attempts) then dead-lettered, non-retryable errors (auth, rejection) dead-letter at once; an admin requeues. An Encapsulated PDF builder (`buildEncapsulatedPdf`) exists for when the sealed PDF renderer lands.

### Modality worklist and MPPS (design)

```mermaid
flowchart LR
  B["Booking + exam scheduled on equipment"] --> I["buildWorklistItem()\naccession, patient, modality, station AET,\nStudyInstanceUID assigned"]
  I --> F[".wl file / MWL service\n(Edge Gateway or Orthanc worklist plugin)"]
  F -->|"C-FIND SCP"| MOD["Modality"]
  MOD -->|"images carry the StudyInstanceUID + accession"| P["PACS"]
  MOD -->|"MPPS N-CREATE / N-SET"| GW["Edge Gateway (decodes)"]
  GW -->|"{status, accession, station}"| MP["mppsToExamEvent()"]
  MP -->|"IN PROGRESS = start\nCOMPLETED = complete_acquisition\nDISCONTINUED = mark_incomplete"| EX["exam state machine"]
```

DICOM network services run at the edge, never in the cloud API. This repo provides the pure parts (item builder, MPPS-to-event mapping, AE-title and modality validation) and stores the worklist AE settings in the connection config for the gateway. Gateway shell, listener, store-and-forward and mTLS remain R-P1-1.

### Errors and what the user sees

| Code | HTTP | Meaning |
|---|---|---|
| `PACS_AUTH` | 502 | archive rejected credentials (never says which, never echoes them) |
| `PACS_TIMEOUT` | 504 | hard deadline hit (default 15 s, 0.5 to 120 s configurable) |
| `PACS_TLS` | 502 | certificate untrusted, hostname mismatch, or client certificate required |
| `PACS_UNAVAILABLE` | 503 | connect error, reset, 5xx, 429 |
| `PACS_REJECTED` / `PACS_NOT_FOUND` | 422 / 404 | archive refused, non-DICOM answer, UID invalid, not found |
| `PACS_CONFIG` | 422 | configuration not acceptable (also the SSRF guard) |
| `FEATURE_DISABLED`, `SECRETS_NOT_CONFIGURED`, `SECRET_NOT_FOUND`, `SECRET_REF_INVALID` | 409/503/422/400 | gates and references |

### PHI rules, enforced and tested

- Log lines have a closed field set (`op`, `status`, `code`, `ms`); there is no way to attach a patient name, accession or query. Errors never include response bodies.
- Audit rows for these features carry host, auth type, hashed UID prefixes, codes and counts: no URLs with paths, no references, no secrets, no accession or names (test greps the audit trail for the sentinel patient, accession and password).
- URLs carry only UIDs (plus a fragment token). Secrets are write-only through the API.

## 3. Google Drive export

### Consent, connect, use, disconnect

```mermaid
sequenceDiagram
  autonumber
  participant Ad as Admin (browser)
  participant A as Kiorly API
  participant G as Google OAuth (or mock)
  participant D as Google Drive (or mock)
  Ad->>A: POST /integrations/drive/connect {consent: accepted, version}
  A->>A: audit DRIVE_CONSENT_GIVEN, store single-use state + PKCE verifier (secret)
  A-->>Ad: authUrl (scope drive.file, offline, S256)
  Ad->>G: sign in and allow
  G-->>Ad: redirect /v1/integrations/drive/callback?code&state
  Ad->>A: callback
  A->>G: exchange code + verifier
  A->>A: refuse unless scope is exactly drive.file and a refresh token exists
  A->>D: create folder "Kiorly Radiology exports"
  A->>A: token stored encrypted (secret://drive-token), connection CONNECTED, audit
  A-->>Ad: redirect /app/?drive=connected
  Note over A,D: later: report released (auto or manual)
  A->>A: queue export (same transaction)
  A->>D: resumable upload, chunk by chunk, offset persisted
  Ad->>A: POST /integrations/drive/disable {reason}
  A->>G: revoke token
  A->>A: delete token secret, cancel queue, audit
```

- **Least privilege**: the only scope is `https://www.googleapis.com/auth/drive.file` (files this app creates). The client checks the granted scope is exactly that. Consequence: the app creates its own folder; choosing an existing folder would need Google Picker (not built; does not widen the scope).
- **Consent**: connect refuses unless the caller passes `consent.accepted: true` with the current `DRIVE_CONSENT_VERSION`. The consent text (EN/AR) is shown beside a mandatory checkbox. Who, when and which version is stored and audited. Reconnecting after disconnect needs a new consent.
- **Disconnect** (`POST /v1/integrations/drive/disable`, reason required): revoke at Google (best effort, outcome audited), delete the stored token, mark DISABLED, cancel queued and in-flight exports, no further network calls. Files already in Drive stay (they are the tenant's). If Google withdraws access on its side the connection becomes `AUTH_LOST`, the queue pauses, and reconnecting resumes it.
- **Token storage**: JSON `{refreshToken, accessToken, expiresAtMs}` in the SecretStore as `secret://drive-token`; never in a response, log, audit row or config row. Access tokens refresh a minute before expiry; a 401 mid-upload forces one refresh and continues.
- **What is exported**: `REPORT` = canonical JSON `{schema: "kiorly.radiology.report.v1", reportId, versionNo, kind, accession, modality, patientKey, content, seal}` from a RELEASED, seal-verified version (file `<accession>_report_v<N>.json`, no patient name anywhere); `STUDY` = a ZIP of the study's DICOM instances read from the tenant PACS (`<accession>_study.zip`; needs the PACS flag). Image bytes are buffered in memory (documented limit; streaming is a follow-up). Auto-export of each released report is an opt-in setting.
- **Queue semantics** (table `drive_exports`, unique per kind, source and version):

```mermaid
stateDiagram-v2
  [*] --> PENDING: queued (manual or on release)
  PENDING --> UPLOADING: worker claims (lease 10 min)
  UPLOADING --> DONE: file id stored
  UPLOADING --> FAILED: retryable error, backoff 30 s x 2^n or Retry-After
  FAILED --> UPLOADING: due
  UPLOADING --> UPLOADING: lease expired (crashed worker), resume from server offset
  FAILED --> DEAD: 8 attempts
  UPLOADING --> DEAD: quota, permission, rejected (no retry)
  DEAD --> PENDING: admin requeue
  PENDING --> CANCELLED: disconnect
  FAILED --> CANCELLED: disconnect
  UPLOADING --> PENDING: authorisation revoked (connection AUTH_LOST)
  DONE --> [*]
```

  Resumable upload: init with `X-Upload-Content-Length`, 256 KiB-aligned chunks (default 2 MiB), `Content-Range`, `308` plus `Range` handling, `bytes */total` status query after any interruption, restart when the session is gone or the source bytes changed (SHA-256 mismatch). `appProperties.kxExportId` plus a lookup before starting guarantees no duplicate file when an answer was lost after the file was created.
- **Test mode toggle** `RM_DRIVE_MODE`: `off` (default; `DRIVE_NOT_CONFIGURED`), `mock` (in-process mock Drive and OAuth server with auto-consent: click through locally, never reaches Google), `real` (needs `KX_SECRET_GOOGLE_CLIENT_ID` and `KX_SECRET_GOOGLE_CLIENT_SECRET`, and the redirect URI `RM_DRIVE_REDIRECT_URI` registered in the Google console; without them every connect answers `DRIVE_NOT_CONFIGURED`).

## 4. Admin screens

"Integrations" tab in the web app (`/app`): status chips (feature flag, enabled, last test), PACS form (references only), write-only secrets, test connection, disable with reason, study/viewer/attach tools, attach-back queue with retry; Drive consent block with checkbox gating the connect button, status, auto-export switch, disconnect with reason, export list with retry and progress. English and Arabic (RTL via logical CSS and `dir`), light and dark by `prefers-color-scheme`, strict CSP (no inline script or style, `textContent` only), keyboard operable, 44 px targets. A real browser test clicks the whole Drive round trip against the mock and runs axe-core (WCAG 2.1 A/AA and best-practice rules) in light, dark, Arabic light, Arabic dark and a 375 px phone viewport: zero violations. (It also fixed a real defect in the existing header: the language button's accessible name did not match its visible text.) Screenshot of the real OHIF rendering a synthetic study served by the same URL shape: `img/ohif-synthetic-ct.png`.

## 5. Audit events

`SECRET_STORED`, `SECRET_DELETED`, `PACS_CONFIG_SAVED`, `PACS_CONFIG_ENABLED`, `PACS_CONFIG_DISABLED`, `PACS_TESTED`, `STUDY_LINKED_FROM_PACS`, `VIEWER_LAUNCHED`, `PACS_ATTACH_QUEUED`, `PACS_REPORT_ATTACHED`, `PACS_ATTACH_FAILED`, `PACS_ATTACH_DEAD`, `PACS_ATTACH_REQUEUED`, `DRIVE_CONSENT_GIVEN`, `DRIVE_CONSENT_DENIED`, `DRIVE_CONNECTED`, `DRIVE_CONNECT_FAILED`, `DRIVE_DISABLED`, `DRIVE_AUTH_LOST`, `DRIVE_SETTINGS_CHANGED`, `DRIVE_EXPORT_QUEUED`, `DRIVE_EXPORT_DONE`, `DRIVE_EXPORT_RETRY`, `DRIVE_EXPORT_DEAD`, `DRIVE_EXPORT_REQUEUED`; plus the existing `TRANSFER_FAILED`, `STUDY_RECONCILIATION_FAILED`, `IMAGE_ACCESS_ISSUED`. All go through the hash-chained, append-only audit log.

## 6. Environment variables

| Variable | Purpose |
|---|---|
| `RM_SECRETS_KEY` | 32 bytes base64. Without it PACS and Drive answer `SECRETS_NOT_CONFIGURED` |
| `KX_SECRET_*` | environment-held secrets referenced as `env:KX_SECRET_*` (the only env names a tenant can reference) |
| `RM_PACS_ALLOW_LOOPBACK_HTTP` | `true` only for local development |
| `RM_PACS_ALLOWED_HOSTS` | optional comma list restricting PACS hosts |
| `RM_PUBLIC_BASE_URL` | public API base (viewer proxy root, OAuth redirect default) |
| `RM_DRIVE_MODE`, `RM_DRIVE_REDIRECT_URI` | `off`/`mock`/`real` and the registered redirect |
| `RM_WORKERS` | `off` disables the 30 s background ticks |

## 7. Evidence: what was proven

Local test PACS: `kiorly-radiology/scripts/orthanc-test-env.sh up` starts Orthanc **1.13.1** (image `orthancteam/orthanc`, digest `sha256:25738bcd…81a4cd30`; GPL-3.0, run only as a separate container) with the DICOMweb, worklist and OHIF plugins, basic auth, and a second instance with TLS and mandatory client certificates from a throw-away CA. Data is synthetic (generated by `buildSyntheticCt`; nothing downloaded).

**Proven against real Orthanc** (suite `packages/adapters/test/dicomweb-orthanc.test.ts`, run result in `RAD_TEST_RESULTS.md`):
- QIDO-RS study, series and instance search, including accession search and `includefield`; WADO-RS study retrieval is byte-identical per SOP UID; metadata; STOW-RS store and per-instance failure reporting; duplicate detection; integrity check; reconciliation of patient and accession.
- Attach-back: Basic Text SR with Arabic text and Encapsulated PDF written by our encoder are accepted by Orthanc's independent parser, appear as new series (SR, DOC) in the same study, read back intact.
- Basic auth from secret references; wrong password and no credentials give `PACS_AUTH`; unreachable gives `PACS_UNAVAILABLE`; the real Orthanc frozen with `docker pause` gives `PACS_TIMEOUT` at the deadline and recovers after `unpause`; a black-hole TCP server gives `PACS_TIMEOUT`; 503, 400 and garbage bodies are classified without leaking body text.
- TLS: server verification with a pinned CA, mutual TLS with a client certificate, refusal of an untrusted CA, of a missing client certificate and of a hostname mismatch.
- A real DICOM C-FIND worklist query (Orthanc as SCU against Orthanc's worklist SCP) returns the worklist item we generated, and nothing for an unscheduled accession.
- Real OHIF (served by the Orthanc OHIF plugin) renders our synthetic study from the `?StudyInstanceUIDs=` URL shape (screenshot, headless Chromium).
- API end to end on real Orthanc (`apps/api/test/pacs-drive.e2e.test.ts`): config by reference, test connection, pull-sync of a study the "modality" pushed, viewer launch and proxy (valid, wrong study, traversal, POST, tampered, missing, expired token), release, automatic attach-back by the worker, idempotent replay, Drive export of the report and of the study ZIP (3 entries: 2 images + the attached SR), timeout and auth failures, audit trail contents without PHI.
- PHI: sentinel patient name, accession, MRN and password never appear in logs, errors, audit rows or URLs.

**Proven against the mock Drive server only** (`packages/adapters/test/drive.test.ts`, API e2e, browser test): authorisation URL shape, PKCE, code exchange, refresh, revoke, scope enforcement, resumable upload with interruption (dropped socket, answer lost after apply, lease expiry, expired token, rate limit with Retry-After, quota, permission, lost session, 5xx), idempotent re-upload, dead-letter and requeue, AUTH_LOST and reconnect, disconnect semantics, tenant isolation, single-use OAuth state, the whole UI round trip.

## 8. Not proven; needs real vendor credentials, equipment or a decision

| Item | Needs |
|---|---|
| Google OAuth and Drive behaviour | founder-provided OAuth client id and secret, a registered redirect URI, an OAuth consent screen (Google verification is required for sensitive scopes if used beyond test users; `drive.file` is non-sensitive but the app still needs the consent screen configured), then a run with a real test Google account in `RM_DRIVE_MODE=real` |
| Any vendor PACS (dcm4chee, Sectra, PostDICOM, Huawei/on-premise PACS) | the vendor's DICOMweb endpoint and a test account; vendor quirks (auth schemes, `includefield` support, multipart variants) are unknown until then |
| Real modality worklist and MPPS | a real modality or a DICOM simulator, and the Edge Gateway DICOM listener (R-P1-1); the C-FIND proof used Orthanc as the client; MPPS has unit tests only (Orthanc has no MPPS SCP) |
| Diagnostic use of the viewer | FD-R04 evidence; the UI stays labelled "preview, not for diagnostic use" |
| Large studies | image export and WADO retrieval buffer in memory (cap 512 MB); streaming and chunked ZIP are follow-ups; no performance numbers are claimed |
| Production secret store | KMS-backed `SecretStore` (AWS KMS on test, Huawei DEW in Egypt); the Postgres-blob store is real and tested but its master key is an env value |
| Sealed PDF of the report | not built (RAD backlog R-P0-3); attach-back uses the Basic Text SR; the Encapsulated PDF builder is ready |
| Data residency, DPA with Google, patient consent wording | counsel; the consent text is engineering wording, not legal advice |
| Pick an existing Drive folder | Google Picker (not built; keeps the narrow scope) |

## 9. Runbooks (added to `RAD_RUNBOOKS.md`)

9. **PACS attach-back dead-lettered.** Integrations tab, "Report attach-back queue", read the code: `PACS_AUTH` rotate the secret (`PUT /integrations/secrets/:name`) then Retry; `PACS_TLS` fix the CA or certificate; `PACS_NOT_FOUND`/`NO_STUDY` the study left the archive: re-send or sync; Retry requeues with attempts reset.
10. **Drive exports stuck.** `AUTH_LOST`: connect again (same consent flow; paused exports resume). `DRIVE_QUOTA_EXCEEDED`: free space, then Retry. `DRIVE_RATE_LIMITED`: automatic. To stop everything at once: Disconnect (reason required); it revokes and cancels.
