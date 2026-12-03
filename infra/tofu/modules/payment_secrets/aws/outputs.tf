output "kms_key_id" { value = aws_kms_key.payments.key_id }
output "secret_names" { value = { for k, v in aws_secretsmanager_secret.payment : k => v.name } }
output "reference_prefix" {
  description = "Neutral reference prefix for payment configuration (cloud-independent): secret:/<product>/<env>/"
  value       = "secret:/${var.product}/${var.env}/"
}
output "workload_binding" {
  description = "Deployment variables for the payment workload (names and ids only, no secret)."
  value       = { SECRET_STORE = "aws-sm", SECRET_ENVIRONMENT = var.env, AWS_REGION = data.aws_region.this.name }
}
output "reader_policy_json" { value = data.aws_iam_policy_document.read.json }
