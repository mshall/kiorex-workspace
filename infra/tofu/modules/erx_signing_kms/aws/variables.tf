variable "name_prefix" { type = string }
variable "tags" {
  type    = map(string)
  default = {}
}
variable "market" {
  type        = string
  description = "Two-letter market code (EG, SA, AE ...). One key per market."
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
  description = "AWS account id (passed in, so planning needs no API call)."
  validation {
    condition     = can(regex("^[0-9]{12}$", var.account_id))
    error_message = "account_id must be 12 digits."
  }
}
variable "signer_principal_arns" {
  type        = list(string)
  description = "IAM role ARNs that may call kms:Sign and kms:GetPublicKey: the Clinic API task role and nothing else."
  validation {
    condition     = length(var.signer_principal_arns) >= 1
    error_message = "At least one signer principal is required (the Clinic API role)."
  }
}
variable "break_glass_principal_arns" {
  type        = list(string)
  description = "The human break-glass role(s) that may administer, disable or schedule deletion of the key. Required: without one the key could never be administered."
  validation {
    condition     = length(var.break_glass_principal_arns) >= 1
    error_message = "At least one break-glass principal is required."
  }
}
variable "deletion_window_days" {
  type        = number
  default     = 30
  description = "Waiting period after ScheduleKeyDeletion (7 to 30). Deleting this key makes every signature it made unverifiable, so the maximum is the default."
  validation {
    condition     = var.deletion_window_days >= 7 && var.deletion_window_days <= 30
    error_message = "deletion_window_days must be 7 to 30."
  }
}
