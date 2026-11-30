output "key_id" { value = huaweicloud_kms_key.sign.id }
output "key_arn" {
  value       = null
  description = "Huawei keys have no ARN; use key_id."
}
output "key_alias" { value = huaweicloud_kms_key.sign.key_alias }
output "algorithm" { value = "ES256 (EC_P256, ECDSA_SHA_256)" }
output "usage" { value = "SIGN_VERIFY" }
output "config_for_clinic" {
  description = "The environment values the Clinic needs (none is a secret; the access key pair comes from the CSMS secret at deploy time)."
  value = {
    ERX_SIGNER            = "huawei-kms"
    ERX_SIGNER_KMS_KEY_ID = huaweicloud_kms_key.sign.id
  }
}
