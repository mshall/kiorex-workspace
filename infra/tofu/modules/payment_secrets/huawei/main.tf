# Payment secrets on Huawei Cloud (Egypt production): a dedicated DEW/KMS symmetric key and one CSMS secret per purpose.
# Secret name = "<product>-<env>-<purpose>" = @kiorex/engines secretStore HuaweiCsmsStore.secretName("/<product>/<env>/<purpose>") (CSMS names: ^[a-zA-Z0-9_-]{1,64}$).
# Attribute names checked against the huaweicloud provider 1.101.0 schema (tofu providers schema, 3 Dec 2026). Never applied: validate only.
# CSMS needs an initial value, so each secret starts with the sentinel "__UNSET__", which the engines resolver treats as NOT_FOUND (fail closed) until the founder puts a version.
locals {
  base = "${var.product}-${var.env}"
}

resource "huaweicloud_kms_key" "payments" {
  key_alias         = "${var.name_prefix}-pay-secrets-${var.env}"
  key_description   = "${var.name_prefix} Kiorly Pay payment secrets (${var.env}). Destroying it destroys every payment secret."
  key_algorithm     = "AES_256"
  key_usage         = "ENCRYPT_DECRYPT"
  pending_days      = tostring(var.key_deletion_window_days)
  is_enabled        = true
  rotation_enabled  = true
  rotation_interval = var.key_rotation_days
  tags              = merge(var.tags, { purpose = "payment-secrets", env = var.env })
}

resource "huaweicloud_csms_secret" "payment" {
  for_each    = toset(var.purposes)
  name        = "${local.base}-${each.value}"
  description = "${var.name_prefix} payment ${each.value} (value set by the founder per runbook; never in OpenTofu)"
  kms_key_id  = huaweicloud_kms_key.payments.id
  secret_text = "__UNSET__"
  expire_time = var.secret_expiry_epoch_ms
  tags        = merge(var.tags, { purpose = "payment-secret", env = var.env })
  lifecycle {
    ignore_changes = [secret_text] # values are put outside OpenTofu
  }
}

# Read-only custom policy for the payment workload's agency (attach in the compute module). Action names: see variable csms_read_actions (UNVERIFIED).
resource "huaweicloud_identity_role" "read" {
  name        = "${var.name_prefix}-pay-secrets-read-${var.env}"
  description = "Read Kiorly Pay payment secrets (${var.env}) and decrypt with their key; nothing else."
  type        = "XA"
  policy = jsonencode({
    Version = "1.1"
    Statement = [{
      Effect   = "Allow"
      Action   = var.csms_read_actions
      Resource = concat([for s in huaweicloud_csms_secret.payment : "CSMS:*:*:secret:${s.name}"], ["KMS:*:*:KeyId:${huaweicloud_kms_key.payments.id}"])
    }]
  })
}

resource "huaweicloud_csms_event" "payments" {
  count                    = var.notification_target_urn == null ? 0 : 1
  name                     = "${var.name_prefix}-pay-secrets-${var.env}"
  event_types              = var.csms_event_types
  status                   = "ENABLED"
  notification_target_type = "SMN"
  notification_target_id   = var.notification_target_urn
  notification_target_name = "${var.name_prefix}-pay-secrets-${var.env}"
}
