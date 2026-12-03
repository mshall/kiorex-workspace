variable "name_prefix" {
  type        = string
  description = "Resource name prefix, e.g. kx-test or kx-pro."
}
variable "tags" {
  type    = map(string)
  default = {}
}
variable "product" {
  type        = string
  default     = "kiorex"
  description = "First segment of the secret reference /{product}/{env}/{purpose}."
}
variable "env" {
  type        = string
  description = "Second segment of the reference and SECRET_ENVIRONMENT of the workload (test, pilot, prod). One key and one secret set per environment; never shared."
  validation {
    condition     = can(regex("^[a-z0-9][a-z0-9_-]{0,15}$", var.env))
    error_message = "env must be a short lowercase id such as test, pilot or prod."
  }
}
variable "purposes" {
  type        = list(string)
  description = "Payment secret purposes, the third reference segment. Default = kiorex-platform pay/psp-config.ts PSP_SECRETS at 3 Dec 2026. Containers only: values are put by the founder (runbook PAY_SECRET_ROTATION_RUNBOOK.md), never in tfvars or state."
  default = [
    "paymob-secret-key", "paymob-public-key", "paymob-hmac-secret", "paymob-integration-ids",
    "fawry-merchant-code", "fawry-secure-key",
    "instapay-api-key", "instapay-webhook-secret", "bank-ipn-webhook-secret", "cardgw-api-key", "cardgw-webhook-secret",
    "stripe-secret-key", "stripe-webhook-secret", "kiorexpay-api-key", "kiorexpay-webhook-secret", "payment-fingerprint-pepper", "pay-link-secret",
  ]
  validation {
    condition     = alltrue([for p in var.purposes : can(regex("^[a-z0-9][a-z0-9-]{0,40}$", p))])
    error_message = "purposes are lowercase ids (letters, digits, hyphen), max 41 characters, so the Huawei CSMS name stays within 64."
  }
}
variable "reader_principals" {
  type        = list(string)
  default     = []
  description = "Workloads that may READ payment secrets. AWS: IAM role names (the platform API task role). Huawei: unused here; the output custom policy is attached to the workload agency in the compute module."
}
variable "key_deletion_window_days" {
  type        = number
  default     = 30
  description = "Delay before a scheduled key deletion takes effect (AWS 7-30, Huawei pending_days 7-1096). Maximum by default: destroying the key destroys every payment secret."
}
variable "key_rotation_days" {
  type        = number
  default     = 365
  description = "Automatic rotation period of the symmetric key material (AWS 90-2560, Huawei 30-365). Secret VALUES rotate per runbook, not here."
}
variable "secret_recovery_window_days" {
  type        = number
  default     = 30
  description = "AWS only: days a deleted secret stays recoverable."
}
variable "secret_expiry_epoch_ms" {
  type        = number
  default     = null
  description = "Huawei only: optional CSMS expire_time (epoch ms) on every secret; the engines resolver refuses expired values and raises an 'expiring' event 7 days before."
}
variable "notification_target_urn" {
  type        = string
  default     = null
  description = "Huawei only: SMN topic URN for CSMS secret events (version created, expiry, deletion). Null = no event subscription."
}
variable "csms_event_types" {
  type        = list(string)
  default     = ["SECRET_VERSION_CREATED", "SECRET_VERSION_EXPIRED", "SECRET_ROTATED", "SECRET_DELETED"]
  description = "Huawei only. UNVERIFIED names: confirm against the DEW 'event notification' page before the first human plan."
}
variable "csms_read_actions" {
  type        = list(string)
  default     = ["csms:secret:get", "csms:secretVersion:get", "csms:secretVersion:list", "kms:cmk:decrypt"]
  description = "Huawei only. UNVERIFIED action names for the read-only custom policy: confirm against the DEW fine-grained permissions page before the first human plan."
}
