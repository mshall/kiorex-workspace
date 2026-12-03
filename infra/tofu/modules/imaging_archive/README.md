# imaging_archive (ADR-105)

Object storage for the managed DICOM archive (Orthanc with its S3 storage plugin). Same interface on AWS (S3) and Huawei Cloud (OBS, S3-compatible).

- Private only: public access blocked, TLS-only bucket policy (AWS), private ACL (Huawei).
- Encrypted at rest with a customer-managed key (AWS KMS with yearly rotation / Huawei KMS key id). Orthanc can also encrypt client-side
  (AES-256-GCM, master key outside the bucket); both layers are independent.
- Versioning on; old versions of an object expire after `noncurrent_days` (an overwrite or delete is recoverable for that long).
- Lifecycle is configurable: colder storage after `infrequent_after_days` and `archive_after_days`; **current objects never expire unless
  `expire_after_days` is set**. Medical-record retention is a legal decision for each market; this module does not invent a period.
- Nothing here is applied unless the environment sets `enable_imaging_archive = true` (default false).
