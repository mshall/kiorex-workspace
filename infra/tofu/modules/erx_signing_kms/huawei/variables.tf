variable "name_prefix" { type = string }
variable "tags" {
  type    = map(string)
  default = {}
}
variable "market" {
  type        = string
  description = "Two-letter market code. One key per market."
  validation {
    condition     = can(regex("^[A-Za-z]{2}$", var.market))
    error_message = "market must be a two-letter code."
  }
}
variable "env" {
  type        = string
  description = "test | pilot | prod. Environments never share a key."
  validation {
    condition     = contains(["test", "pilot", "prod"], var.env)
    error_message = "env must be test, pilot or prod."
  }
}
variable "account_id" {
  type        = string
  default     = null
  description = "Unused on Huawei (kept so both clouds take the same inputs)."
}
variable "signer_agency_ids" {
  type        = list(string)
  description = "IAM agency or user ids the Clinic API runs as. Each gets a grant limited to sign, describe-key and get-publickey."
  validation {
    condition     = length(var.signer_agency_ids) >= 1
    error_message = "At least one signer agency is required (the Clinic API)."
  }
}
variable "break_glass_principal_arns" {
  type        = list(string)
  default     = []
  description = "Recorded in the key description for the audit trail. Huawei KMS has no key policy: who may disable or delete is enforced by the account's IAM policies (README), held by the break-glass human only."
}
variable "deletion_window_days" {
  type        = number
  default     = 30
  description = "Waiting period before a scheduled deletion takes effect (7 to 1096 on Huawei). Deleting the key makes every signature it made unverifiable."
  validation {
    condition     = var.deletion_window_days >= 7 && var.deletion_window_days <= 1096
    error_message = "deletion_window_days must be 7 to 1096."
  }
}
