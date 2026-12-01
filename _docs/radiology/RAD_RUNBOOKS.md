# Radiology operational runbooks (1 Dec 2026)

Procedures for the people who run a Kiorly Radiology centre or its platform. Written against the code in `kiorly-radiology`; **not yet exercised in a live drill** (no deployment exists). Metric names are those of `GET /metrics`; alert rules are in `kiorly-radiology/ops/alerts.yml`.

## Kiorex unreachable

Symptom: outbox PENDING grows, dispatch errors. Action: nothing clinical changes (all internal workflows continue); marketplace intake pauses by itself. Backlog drains with backoff when Kiorex returns; DEAD rows (after 8 attempts) need review: fix the cause, set status back to PENDING. Never delete outbox rows.

## PACS or image transfer failing

Exam shows TRANSFER_FAILED. Check gateway health (`queue.pending`, `lastFlushError`); fix link; use "retry transfer" then re-send the study (duplicates are safe). If the PACS stays down, use manual upload (PDF, JPEG, PNG, DICOM only) so reporting can proceed, and record it.

## Study patient mismatch (STUDY_HOLD)

Never merge automatically. A radiologist or supervisor confirms identity with the patient and modality operator; either correct the study at the source or cancel the exam; the decision is audited.

## Critical results

The worker escalates by level; past the last level `manualFallbackRequired` is set: a named person phones the responsible clinician and records the acknowledgement. Notification provider outage never blocks the phone fallback.

## Equipment breakdown

Report it (machine goes OUT_OF_SERVICE); the system lists affected bookings and exams; reschedule each; inform patients through the notification engine. Only an authorised engineer returns it to IN_SERVICE.

## Suspected tampering

Verify the audit hash chain for the organisation; a failed chain is a security incident: freeze changes, preserve backups, notify the data protection owner.

## Restore from backup

Restore into a new database, verify counts and the audit chain, run migrations, then switch connections. The local dump and restore path is tested; a production-scale restore drill is NOT done.

## Change a configuration wrongly

Roll back to the previous version (`rollback`), which creates a new audited version; entitlements are changed only by Kiorly admins.

## PACS report attach-back dead-lettered

Integrations tab, "Report attach-back queue": read the code. `PACS_AUTH`: rotate the secret (`PUT /v1/integrations/secrets/:name`), then Retry. `PACS_TLS`: fix the CA or client certificate secret. `NO_STUDY` or `PACS_NOT_FOUND`: the study left the archive; re-send it or run "Find study in the archive". Retry requeues with attempts reset. Details: `RAD_PACS_DRIVE_INTEGRATION.md`.

## Google Drive exports stuck

`AUTH_LOST`: connect again (same consent flow; paused exports resume by themselves). `DRIVE_QUOTA_EXCEEDED`: free space in the Drive, then Retry. `DRIVE_RATE_LIMITED`: automatic. To stop everything at once: Disconnect and revoke (reason required), which revokes at Google, deletes the token and cancels the queue; exported files stay in the tenant's Drive.

## API down

Symptoms: `/healthz` fails, `rm_up` absent, staff apps show offline banners. Check `/readyz` (database reachable?), the process logs (errors are logged by code, never with patient data), and the last migration (`schema_migrations`). Roll the previous image back; migrations are additive so an older build still runs. Clinical work continues on paper in the meantime: the critical-result phone fallback does not depend on the API.

## Peer review

If the review queue grows (`rm_reports_in_review`), check that at least two radiologists are active: a report cannot be approved by its author. A radiologist who left must have their open drafts reassigned by an administrator with `POST /v1/reports/:id/reassign` (audited, needs a reason; there is no screen for it yet). An organisation with one radiologist must switch `peerReviewRequired` off with a recorded reason, or arrange a second reader.

## Notifications

Patient notifications (report ready, appointment reminder) are queued in `notifications_log` and sent by a worker with retry and backoff; after 6 failures a row is DEAD (`rm_notifications_dead`). Read the reason in the Configuration screen's notification status (`GET /v1/notifications/status`). Fix the provider or the recipient id, then set the row back to PENDING in the database (a console action is not built). Critical-result delivery never relies on this queue: it has its own channels and the phone fallback.

## Modality worklist and MPPS

A machine shows no worklist: set its DICOM AE title (Configuration, Machines). The gateway must use a service token holding only `radiology.gateway`. An MPPS "in progress" for an exam nobody started is recorded as NEEDS_HUMAN_START and never starts the exam: a technician starts it on screen (all safety gates apply). An MPPS "completed" for an exam that is not in progress is ignored and audited. Replays are safe (same SOP instance and status).

## Sharing and public verification

A shared link is shown once and cannot be recovered: create a new one. Withdraw a link at any time (Reporting, Share). A link opens only the sealed report. If a verification code reports a report as superseded, an amendment exists: open the current version. If `SEAL_BROKEN` appears, the stored content no longer matches its seal: treat as a security incident (see Suspected tampering).

## Billing

One charge is captured per completed examination and never blocks care. Void a wrong charge with a reason (Billing). Issue an invoice per booking; numbers are sequential per centre and year. The CSV export holds ids and amounts only (no patient names). Insurance claims are not built: insurance payers need the insurance engine and payer contracts.

## Onboarding a centre

Kiorly administrators use Configuration, "Onboard a radiology centre": it creates the organisation, a branch, a department, a service and a machine per chosen modality, the release policy and built-in EN/AR report templates. Everything starts switched off. To switch the service on, a founder-approved gate evidence reference is recorded with the `radiology.enabled` flag. Then create staff identities in Kiorex Passport and assign radiology roles; set machine AE titles; connect the PACS (Integrations).
