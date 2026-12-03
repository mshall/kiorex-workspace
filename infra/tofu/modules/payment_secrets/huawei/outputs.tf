output "kms_key_id" { value = huaweicloud_kms_key.payments.id }
output "secret_names" { value = { for k, v in huaweicloud_csms_secret.payment : k => v.name } }
output "reference_prefix" {
  description = "Neutral reference prefix for payment configuration (cloud-independent): secret:/<product>/<env>/"
  value       = "secret:/${var.product}/${var.env}/"
}
output "workload_binding" {
  description = "Deployment variables for the payment workload (names and ids only). HUAWEI_CSMS_ENDPOINT and HUAWEI_PROJECT_ID come from the env root (verified endpoint list)."
  value       = { SECRET_STORE = "huawei-csms", SECRET_ENVIRONMENT = var.env }
}
output "reader_policy_json" { value = huaweicloud_identity_role.read.policy }
