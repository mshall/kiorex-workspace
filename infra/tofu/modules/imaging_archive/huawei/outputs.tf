output "bucket" { value = huaweicloud_obs_bucket.images.bucket }
output "bucket_arn" { value = null }
output "kms_key_arn" { value = var.kms_key_id }
