variable "name_prefix" { type = string }
variable "tags" {
  type    = map(string)
  default = {}
}
variable "host_role_name" {
  type        = string
  description = "IAM role of the compute host that runs the archive container (it reads and writes objects; nothing else does)."
}
variable "infrequent_after_days" {
  type    = number
  default = 90
  validation {
    condition     = var.infrequent_after_days >= 30
    error_message = "S3 Standard-IA needs at least 30 days."
  }
}
variable "archive_after_days" {
  type        = number
  default     = 365
  description = "Move to Glacier Instant Retrieval (still millisecond reads, so the viewer keeps working). 0 disables."
  validation {
    condition     = var.archive_after_days == 0 || var.archive_after_days >= 90
    error_message = "archive_after_days is 0 (off) or at least 90."
  }
}
variable "expire_after_days" {
  type        = number
  default     = null
  description = "null (default) = images are never deleted by lifecycle. Set only from the market's legal retention period."
  validation {
    condition     = var.expire_after_days == null || try(var.expire_after_days >= 365, false)
    error_message = "expire_after_days is null or at least 365."
  }
}
variable "noncurrent_days" {
  type    = number
  default = 30
}
