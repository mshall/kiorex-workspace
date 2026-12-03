# Validate-only example (Egypt production on Huawei Cloud). The region is a deliberate placeholder until the founder verifies Huawei Cloud Egypt availability. NEVER apply this.
terraform {
  required_version = ">= 1.9.0"
  required_providers {
    huaweicloud = { source = "huaweicloud/huaweicloud", version = "~> 1.70" }
  }
}
provider "huaweicloud" {
  region     = "REPLACE_AFTER_REGION_VERIFICATION"
  access_key = "plan-only"
  secret_key = "plan-only"
}
module "payment_secrets" {
  source                  = "../../huawei"
  name_prefix             = "kx-pro"
  env                     = "prod"
  notification_target_urn = "urn:smn:REPLACE_AFTER_REGION_VERIFICATION:project:kx-pro-pay-alerts"
}
output "workload_binding" { value = module.payment_secrets.workload_binding }
output "reference_prefix" { value = module.payment_secrets.reference_prefix }
