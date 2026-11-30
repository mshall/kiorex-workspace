output "key_id" { value = aws_kms_key.sign.key_id }
output "key_arn" { value = aws_kms_key.sign.arn }
output "key_alias" { value = aws_kms_alias.sign.name }
output "algorithm" { value = "ES256 (ECC_NIST_P256, ECDSA_SHA_256)" }
output "usage" { value = "SIGN_VERIFY" }
output "config_for_clinic" {
  description = "The environment values the Clinic needs (none is a secret). The kid is chosen by a human when the key goes live."
  value = {
    ERX_SIGNER            = "aws-kms"
    ERX_SIGNER_KMS_KEY_ID = aws_kms_key.sign.arn
  }
}
