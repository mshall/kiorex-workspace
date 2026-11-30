locals {
  alias_name = "${var.name_prefix}-erx-sign-${lower(var.market)}-${var.env}"
}

# Asymmetric EC P-256 signing key in DEW/KMS. Nothing can export it. Rotation is a runbook step (new key, new kid, old key stays in the JWKS for 10 years).
# Validated with `tofu validate` only; never applied. Confirm the attribute names against the provider version in use before the first human plan.
resource "huaweicloud_kms_key" "sign" {
  key_alias        = local.alias_name
  key_description  = "eRx prescription signing (ES256) market=${upper(var.market)} env=${var.env}. Destroying it makes past signatures unverifiable. Break-glass: ${join(",", var.break_glass_principal_arns)}"
  key_algorithm    = "EC_P256"
  key_usage        = "SIGN_VERIFY"
  pending_days     = tostring(var.deletion_window_days)
  is_enabled       = true
  rotation_enabled = false # not available for asymmetric keys
  tags             = merge(var.tags, { purpose = "erx-signing", market = upper(var.market), env = var.env })
}

# The Clinic API may only sign and read the public key.
resource "huaweicloud_kms_grant" "signer" {
  for_each          = toset(var.signer_agency_ids)
  key_id            = huaweicloud_kms_key.sign.id
  type              = "user"
  grantee_principal = each.value
  operations        = ["sign", "describe-key", "get-publickey"]
  name              = "${local.alias_name}-signer"
}
