variable "name_prefix" { type = string }
variable "tags" {
  type    = map(string)
  default = {}
}
variable "kms_key_id" {
  type        = string
  description = "Huawei KMS key for OBS server-side encryption (created and rotated in KMS; never a default key)."
}
variable "infrequent_after_days" {
  type    = number
  default = 90
}
variable "archive_after_days" {
  type        = number
  default     = 0
  description = "Move to COLD. 0 (default) keeps WARM, because COLD needs a restore before the viewer can read it."
}
variable "expire_after_days" {
  type        = number
  default     = null
  description = "null (default) = never deleted by lifecycle. Set only from the market's legal retention period."
  validation {
    condition     = var.expire_after_days == null || try(var.expire_after_days >= 365, false)
    error_message = "expire_after_days is null or at least 365."
  }
}
