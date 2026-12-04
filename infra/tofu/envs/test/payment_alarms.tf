# Kiorly Pay alarms (WS4, founder-approved 4 Dec 2026). Separate from module.stack so it is planned and applied on its own:
#   tofu plan -target=module.payment_alarms
module "payment_alarms" {
  count            = local.on_aws ? 1 : 0
  source           = "../../modules/payment_alarms/aws"
  name_prefix      = "kx-test"
  env              = "test"
  region           = var.aws_region
  tags             = var.tags
  definitions_file = "${path.module}/../../../../platform/observability/payments/generated/cloudwatch-alarms.json"
}
