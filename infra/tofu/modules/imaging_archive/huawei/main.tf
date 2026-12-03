resource "huaweicloud_obs_bucket" "images" {
  bucket        = "${var.name_prefix}-imaging-archive"
  acl           = "private"
  storage_class = "STANDARD"
  versioning    = true
  encryption    = true
  sse_algorithm = "kms"
  kms_key_id    = var.kms_key_id
  force_destroy = false
  tags          = merge(var.tags, { DataClass = "PHI-imaging" })

  lifecycle_rule {
    name    = "tiering"
    enabled = true
    transition {
      days          = var.infrequent_after_days
      storage_class = "WARM"
    }
    dynamic "transition" {
      for_each = var.archive_after_days > 0 ? [1] : []
      content {
        days          = var.archive_after_days
        storage_class = "COLD"
      }
    }
    dynamic "expiration" {
      for_each = var.expire_after_days == null ? [] : [1]
      content { days = var.expire_after_days }
    }
  }
}
