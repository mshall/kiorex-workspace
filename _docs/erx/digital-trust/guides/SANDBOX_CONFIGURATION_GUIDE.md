# Sandbox configuration guide

Date 12 Dec 2026. Spec section 53. For engineers and operators setting up non-production environments. **Only the mock provider exists.** There is no real provider sandbox, so the steps for obtaining one are a template (register X-04). Use synthetic data only. Never put real credentials in this repository, in documents, or in chat.

## Environments
| Environment | Provider kind | Notes |
|---|---|---|
| local, CI | mock | scenario switches allowed |
| kx-test | mock (and later SANDBOX kind) | deployed by Actions; flags per tenant |
| production | PRODUCTION kind only | mock and sandbox are refused by the gate; out of scope here |

## Configure the mock (BUILT)
1. Use the engine's mock provider (`digital-trust-mock.ts`); it is a test double with MOCK-NONPROD certificates. A mock evidence record is never classified as a qualified personal signature.
2. Scenario switches (non-production only) simulate failures: `#timeout #down #revoked #expired #untrusted #lostresponse #unverified`. Mock webhooks are signed with a public test key.
3. In Clinic, enable per test tenant the flags `ERX_DOCTOR_SIGNING` and `ERX_LIFECYCLE_V2` in the environment of that deployment only. Leave `ERX_SIGNER` configuration as in `ERX_SIGNING_RUNBOOK.md` (dev key only on non-production stacks; production refuses it).
4. Enable `CLINICAL_SAFETY_V2_ENABLED` only on test tenants if you want the alert evidence rows.
5. For Pharmacy, `ERX_SIGNATURE_VERIFY` with a trusted key set URL or JSON; `ERX_ALLOW_DEV_KEYS=1` is for test stacks only.
6. Country policy: use the fixtures (`EG`, `SA`, `AE`); every value is UNVERIFIED and restrictive. Production use needs validated policy.

## Template: connecting a real provider sandbox (when one exists)
1. Official documentation received and recorded in the register; version and date noted (X-01 or X-02).
2. Sandbox credentials issued to a named person; stored only in the secret store; registered in the register as received, with no value written.
3. Create the provider record at `NOT_CONFIGURED`; move to `SANDBOX_CONFIGURED` by maker-checker with the evidence link.
4. Implement the adapter against the `DigitalTrustProvider` port and the official documentation; no endpoint is guessed.
5. Run the port contract tests plus provider-specific cases: enrolment, success, timeout, lost response, revoked, expired, wrong chain.
6. A different person marks `SANDBOX_VERIFIED`. Sandbox-kind providers can never go beyond `SECURITY_REVIEWED`; production needs a separate production-kind record.

## Test data
Synthetic doctors, patients, prescriptions. Prescription content never goes into events, logs or tickets. Reset kx-test tenants through existing test-data scripts, not by editing databases.
