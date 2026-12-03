# Image storage (PACS): onboarding guide

For the founder and the operator onboarding a radiology centre. Decision: ADR-105. Status on 3 Dec 2026: **built and tested on a laptop against a real Orthanc
archive with encrypted object storage; not deployed anywhere; switched off for every centre.**

## What the centre gets

| Situation | What we connect | Who runs the archive |
|---|---|---|
| The centre has no PACS | Kiorly's **managed archive**: one Orthanc for that centre, images in our encrypted bucket (AWS S3 on test, Huawei OBS in Egypt) | Kiorly |
| The centre already has a PACS that speaks DICOMweb | Their PACS, through the same connection screen | The centre or its vendor |
| No machine connection yet | **Manual upload** of DICOM files from the exam screen, stored in whichever archive is connected | nobody extra |

Images never go to Kiorex. Doctors and patients on Kiorex see the released report; the images stay with the centre.

## Before the first real centre (founder decisions and approvals)

1. **Approve the infrastructure**:
   - In OpenTofu, set `enable_imaging_archive = true` for the environment. This creates the bucket, its KMS key and the host's access.
   - Add `orthanc` to the environment's databases and products.
   - Mirror the Orthanc image into our registry at a fixed version.
   - Deploy with `--tag orthanc=<tag>`.

   None of this is done.
2. **Set the retention period.** Lifecycle moves old images to cheaper storage but **never deletes** unless a period is set. Get the legal retention period for
   medical images in each market from counsel, then set `expire_after_days`.
3. **Decide the network path for machines.** A CT or MRI sends images over DICOM (port 4242), which must not be open to the internet. Pick one per centre:
   - A site-to-site VPN or private link.
   - A small gateway box at the centre (the Edge Gateway design).
   - Manual upload only, as a start.

   This is **not built yet**.
4. **Sign the vendor terms if a centre brings its own PACS.** You need its DICOMweb URL, an account for Kiorly, and TLS (mutual TLS preferred). The centre's vendor confirms DICOMweb
   support (QIDO-RS, WADO-RS, STOW-RS); we do not claim compatibility with any specific product until we have tested it.

## Onboarding one centre (operator steps)

1. **Gate evidence.** Record the gate evidence for `radiology.pacs.dicomweb` for that organisation (the flag is launch-locked), then switch it on.
2. **Managed archive only:**
   - Bind the archive to the centre: `RM_PACS_MANAGED_ARCHIVES=orthanc=<organisation id>` in the Radiology settings. One archive serves exactly one organisation; a second centre gets its own archive.
   - Create the archive's Radiology account in the `orthanc` secret bag (`ORTHANC__REGISTERED_USERS`). Put the bucket name and region there too.
   - For the second encryption layer, add the key file `/opt/kx/env/orthanc-keys/master.key` (created with `openssl rand -base64 32`, kept only in the secret store) and `STORAGE_ENCRYPTION`.
3. **In Radiology, as the centre's administrator:**
   - Store the archive user and password as secrets. They are write-only; nobody can read them back.
   - Enter the connection: `http://orthanc:8042/dicom-web` for the managed archive, or the vendor's HTTPS URL.
   - Press **Test**. It must say OK.
4. **Modalities.** At each machine:
   - Set the archive as the storage destination (AE title, host and port of the archive, over the private path).
   - Set the worklist (MWL) so the machine uses our accession number and patient key; the study is then matched automatically.
5. **Viewer.** Set the viewer address (OHIF) in the connection. Staff open images from the exam. Each opening is logged, and the link expires after 5 minutes.

## What happens day to day

- **The machine sends images:** Radiology picks them up within one background round (30 s) and links them to the exam. A study whose patient does not match is **held** for a person to resolve; it is never shown on the wrong exam.
- **Archive down:** the exam is untouched while Radiology retries in the background. A technologist pressing Sync sees the error and the exam shows TRANSFER_FAILED. Retry once the archive is back.
- **Duplicates** (a machine sending twice) are stored and linked once.
- **Released reports** can be written back into the archive as a DICOM report object next to the images (setting "attach reports").

## Sizing (kx-test, measured on a laptop with synthetic images)

| Item | Need |
|---|---|
| Orthanc memory | 25 MiB idle, 32 MiB after 300 instances; limit set to 512 MiB on the 4 GB test host. Real CT and MR studies were not measured: watch it in the first week. |
| Host disk for images | **none** (every image object is in the bucket) |
| Index database | about 12 MB for the first 300 images, mostly fixed overhead; roughly kilobytes per image after that (estimate) |
| Bucket | grows with the studies: typically tens of MB (X-ray) to several hundred MB (CT, MR) per study (industry ranges, not measured here) |

## What is proven and what is not

**Proven** (locally, synthetic images only):
- A real Orthanc archive storing every object encrypted in an S3-compatible bucket. The bucket holds ciphertext, and a read returns the exact original bytes.
- A real DICOM C-STORE from a second Orthanc acting as the machine.
- Automatic pick-up, report, release, and the patient and Kiorex read-through.
- Each viewing session audited once; an expired link refused.
- The failure paths: archive down, duplicates, wrong patient, and another centre trying to use this centre's archive.

**Not proven:**
- Any real modality, real network path, real centre, real AWS or Huawei bucket, or any vendor PACS.
- Performance with full-size studies.
