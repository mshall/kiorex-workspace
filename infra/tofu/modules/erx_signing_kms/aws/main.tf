locals {
  alias_name = "alias/${var.name_prefix}-erx-sign-${lower(var.market)}-${var.env}"
  root_arn   = "arn:aws:iam::${var.account_id}:root"
}

# Asymmetric ECDSA P-256 signing key. Nothing can export it. Automatic rotation does not exist for asymmetric keys: rotation is a runbook step (new key, new kid, old key stays in the JWKS for 10 years).
resource "aws_kms_key" "sign" {
  description              = "eRx prescription signing (ES256) market=${upper(var.market)} env=${var.env}. Destroying it makes past signatures unverifiable."
  key_usage                = "SIGN_VERIFY"
  customer_master_key_spec = "ECC_NIST_P256"
  enable_key_rotation      = false
  deletion_window_in_days  = var.deletion_window_days
  multi_region             = false # one key, one region: data stays in the market's region
  tags                     = merge(var.tags, { purpose = "erx-signing", market = upper(var.market), env = var.env })
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        # Without a root statement the key could be orphaned. It grants no signing: the Deny below removes Sign from everyone but the signer role, and administration is Denied to everyone but break-glass.
        Sid       = "AccountRootForIamPolicies"
        Effect    = "Allow"
        Principal = { AWS = local.root_arn }
        Action    = ["kms:DescribeKey", "kms:GetKeyPolicy", "kms:ListResourceTags"]
        Resource  = "*"
      },
      {
        Sid       = "SignAndPublishOnlyToTheClinicApi"
        Effect    = "Allow"
        Principal = { AWS = var.signer_principal_arns }
        Action    = ["kms:Sign", "kms:GetPublicKey", "kms:DescribeKey"]
        Resource  = "*"
      },
      {
        Sid       = "BreakGlassAdministration"
        Effect    = "Allow"
        Principal = { AWS = var.break_glass_principal_arns }
        Action = [
          "kms:Create*", "kms:Describe*", "kms:Enable*", "kms:List*", "kms:Put*", "kms:Update*", "kms:Revoke*", "kms:Disable*", "kms:Get*", "kms:Delete*",
          "kms:TagResource", "kms:UntagResource", "kms:ScheduleKeyDeletion", "kms:CancelKeyDeletion",
        ]
        Resource = "*"
      },
      {
        Sid       = "NobodyElseSigns"
        Effect    = "Deny"
        Principal = "*"
        Action    = ["kms:Sign"]
        Resource  = "*"
        Condition = { StringNotEquals = { "aws:PrincipalArn" = var.signer_principal_arns } }
      },
      {
        Sid       = "NobodyElseDestroysOrDisables"
        Effect    = "Deny"
        Principal = "*"
        Action    = ["kms:ScheduleKeyDeletion", "kms:DisableKey", "kms:PutKeyPolicy", "kms:DeleteImportedKeyMaterial", "kms:CreateGrant"]
        Resource  = "*"
        Condition = { StringNotEquals = { "aws:PrincipalArn" = var.break_glass_principal_arns } }
      },
    ]
  })
}

resource "aws_kms_alias" "sign" {
  name          = local.alias_name
  target_key_id = aws_kms_key.sign.key_id
}
