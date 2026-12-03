# ADR-105: Radiology real image storage (managed DICOMweb archive)

**Status: Accepted (3 Dec 2026, founder decision "store Radiology images in real storage, following the recommendation"). Built and tested locally; not deployed.**

## Context

Kiorly Radiology already spoke DICOMweb to a tenant's own PACS (ADR-073, `radiology.pacs.dicomweb`), with a read-only viewer proxy, report attach-back and a fixture
archive as the default. What was missing: storage that Kiorly runs for a centre that has no PACS, encryption and lifecycle for the image objects, automatic pick-up
of studies a modality sends on its own, an audit row per view, and proof against a real archive with real object storage.

## Decision

1. **One port, any archive.** Radiology talks only DICOMweb (QIDO-RS to index, WADO-RS to read, STOW-RS to store) through `DicomWebPacsAdapter`. A commercial
   vendor PACS plugs in through the same per-organisation connection (URL, credentials by secret reference, optional mutual TLS). Nothing in Radiology is
   Orthanc-specific.
2. **Default managed archive: self-hosted Orthanc** (official `orthancteam/orthanc` image, GPL-3.0, run as a separate container and reached only over HTTP and DICOM,
   never linked or bundled) with its DICOMweb plugin:
   - Its index lives in PostgreSQL (database `orthanc` on the host database, so the existing nightly dump covers it).
   - Every image object goes to object storage through its S3 storage plugin, with HybridMode disabled, so no image bytes sit on the host disk:
     - **AWS test:** S3;
     - **Egypt (Huawei Cloud):** OBS, which is S3-compatible (same plugin, with `ENDPOINT` set).
3. **Encryption at rest, two independent layers:**
   - **Server side:** the bucket uses a customer-managed KMS key with yearly rotation, versioning on, a TLS-only policy and public access blocked (`infra/tofu/modules/imaging_archive`).
   - **Client side (optional):** the S3 plugin encrypts each object with AES-256-GCM, under a master key that never enters the bucket.
4. **Lifecycle is configuration, retention is a legal decision:**
   - Objects move to colder storage after a configurable number of days: AWS Standard-IA at 90 days and Glacier Instant Retrieval at 365 days, both still readable in milliseconds; Huawei WARM at 90 days.
   - Current objects are **never expired by default**. `expire_after_days` may be set only from the market's legal retention period, and must be at least 365 days.
   - Old object versions expire after 30 days.
5. **Images arrive two ways:**
   - **Modality C-STORE to the archive:** the background index (`pacsIndexTick`) finds ACQUIRED examinations with no study, looks for their study by accession (QIDO-RS) and reconciles accession and patient exactly like the staff action.
   - **Manual upload:** stored with STOW-RS under the file's own Study, Series and SOP Instance UIDs.
   - A study whose Patient ID is not the examination's patient is held (STUDY_HOLD), never linked.
   - An archive outage seen by the background poll is counted, never written onto the examination; a staff sync records TRANSFER_FAILED.
6. **Viewing:**
   - The browser viewer (OHIF, or the built-in viewer) reads only through Radiology's read-only DICOMweb proxy, with a 5-minute signed token bound to the user and one study. The token carries a per-launch nonce.
   - The archive is never reachable from a browser and no URL is public.
   - Each viewing session writes one `IMAGE_VIEWED` audit row, holding hashes only.
7. **One managed archive serves one organisation.** The operator binds the archive host to its organisation (`RM_PACS_MANAGED_ARCHIVES=orthanc=<orgId>`):
   - Plain HTTP is accepted only for that host, only inside the container network, and only for that organisation.
   - Every other organisation is refused that host, whatever the scheme.
   - Several centres means several archive containers, or a vendor PACS with its own tenancy.
8. **Still off by default.** `radiology.pacs.dicomweb` stays launch-locked and off; the fixture archive remains the default. PHI never appears in logs (closed
   log field set) or in audit details (hashes). Kiorex never receives images: the partner read-through keeps `imagesAvailable: false` (contracts 1.36.0).

## Alternatives

- **A commercial cloud PACS from day one:** possible later through the same port. It costs money per study and creates vendor lock-in before the first centre is live.
- **A managed cloud DICOM service (AWS HealthImaging, Google Healthcare API):**
  - Neither is in Huawei Egypt, so it breaks the AWS-test / Huawei-prod parity.
  - AWS HealthImaging does not speak STOW-RS.
- **Images on the host disk (Orthanc's default storage):** no lifecycle, the host becomes stateful for large data, and backup grows with images. Rejected.
- **One shared Orthanc for all centres using labels:** Orthanc has no hard tenant isolation by itself; a mistake would expose another centre's studies. Rejected
  for now; revisit with the authorization plugin if many small centres need it.

## Consequences

- **Infra:**
  - kx-test gains a dormant `orthanc` compose service (profile `pacs`, 512 MB limit on the 4 GB host) and an optional imaging bucket (`enable_imaging_archive`, default false).
  - Nothing is applied or deployed by this ADR.
- **Before any real centre:**
  - The founder approves the bucket and the deploy.
  - A private network path for DICOM (port 4242) from the centre's modalities to the archive is still needed; it is not built here.
  - Each modality is set up with the archive's AE title. See `_docs/radiology/PACS_ONBOARDING_GUIDE.md`.
  - Retention period per market, confirmed by counsel.
- **Evidence:** kiorly-radiology `apps/api/test/pacs-managed-archive.e2e.test.ts` runs against a real Orthanc that stores in S3-compatible object storage with client-side encryption,
  plus a second Orthanc sending real C-STORE. The paths covered are:
  - store, index, report, release, and the patient and Kiorex read-through;
  - the bucket holds ciphertext only;
  - archive down, duplicate study, wrong patient, expired token, and a managed archive refused to another organisation.

  The earlier suites (`pacs-drive.e2e`, `packages/adapters/test/dicomweb-orthanc.test.ts`) still pass.
