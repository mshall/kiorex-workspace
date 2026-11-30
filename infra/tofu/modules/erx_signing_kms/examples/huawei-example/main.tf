# Validate-only example. The Huawei provider authenticates when it is configured, so a real `tofu plan` needs real read-only credentials (a human step, see README). NEVER apply this.
terraform {
  required_version = ">= 1.9.0"
  required_providers {
    huaweicloud = { source = "huaweicloud/huaweicloud", version = "~> 1.70" }
  }
}
provider "huaweicloud" {
  region     = "af-north-1"
  access_key = "plan-only"
  secret_key = "plan-only"
}
module "erx_signing" {
  source                     = "../../huawei"
  name_prefix                = "kx-prod"
  market                     = "EG"
  env                        = "prod"
  signer_agency_ids          = ["00000000000000000000000000000001"]
  break_glass_principal_arns = ["break-glass-role"]
}
output "plan_config_for_clinic" { value = module.erx_signing.config_for_clinic }
