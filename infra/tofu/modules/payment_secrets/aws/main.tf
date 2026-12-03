# Payment secrets on AWS (kx-test, pilot): a dedicated symmetric KMS key and one EMPTY Secrets Manager secret per purpose.
# Secret id = "<product>/<env>/<purpose>" = @kiorex/engines secretStore AwsSecretsManagerStore.secretId("/<product>/<env>/<purpose>").
# Never applied by an agent: validate (and the fake-provider example plan) only. A secret with no version reads as NOT_FOUND, so the resolver fails closed until the founder puts a value.
data "aws_region" "this" {}

locals {
  base = "${var.product}/${var.env}"
}

resource "aws_kms_key" "payments" {
  description             = "${var.name_prefix} Kiorly Pay payment secrets (${var.env}). Destroying it destroys every payment secret."
  key_usage               = "ENCRYPT_DECRYPT"
  enable_key_rotation     = true
  rotation_period_in_days = var.key_rotation_days
  deletion_window_in_days = var.key_deletion_window_days
  tags                    = merge(var.tags, { purpose = "payment-secrets", env = var.env })
}

resource "aws_kms_alias" "payments" {
  name          = "alias/${var.name_prefix}-pay-secrets-${var.env}"
  target_key_id = aws_kms_key.payments.key_id
}

resource "aws_secretsmanager_secret" "payment" {
  for_each                = toset(var.purposes)
  name                    = "${local.base}/${each.value}"
  description             = "${var.name_prefix} payment ${each.value} (value set by the founder per runbook; never in OpenTofu)"
  kms_key_id              = aws_kms_key.payments.arn
  recovery_window_in_days = var.secret_recovery_window_days
  tags                    = merge(var.tags, { purpose = "payment-secret", env = var.env, secret_purpose = each.value })
}

# Read-only: GetSecretValue and DescribeSecret on these secrets, kms:Decrypt only through Secrets Manager in this region.
data "aws_iam_policy_document" "read" {
  statement {
    sid       = "ReadPaymentSecrets"
    actions   = ["secretsmanager:GetSecretValue", "secretsmanager:DescribeSecret"]
    resources = [for s in aws_secretsmanager_secret.payment : s.arn]
  }
  statement {
    sid       = "DecryptViaSecretsManager"
    actions   = ["kms:Decrypt"]
    resources = [aws_kms_key.payments.arn]
    condition {
      test     = "StringEquals"
      variable = "kms:ViaService"
      values   = ["secretsmanager.${data.aws_region.this.name}.amazonaws.com"]
    }
  }
}

resource "aws_iam_role_policy" "read" {
  for_each = toset(var.reader_principals)
  name     = "${var.name_prefix}-pay-secrets-read-${var.env}"
  role     = each.value
  policy   = data.aws_iam_policy_document.read.json
}
