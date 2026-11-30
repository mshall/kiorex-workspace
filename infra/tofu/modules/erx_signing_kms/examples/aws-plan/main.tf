# Plan-only example: fake provider settings skip every credential and account check, so `tofu plan` calls no cloud. NEVER apply this.
terraform {
  required_version = ">= 1.9.0"
  required_providers {
    aws = { source = "hashicorp/aws", version = "~> 5.80" }
  }
}
provider "aws" {
  region                      = "eu-west-1"
  access_key                  = "plan-only"
  secret_key                  = "plan-only"
  skip_credentials_validation = true
  skip_requesting_account_id  = true
  skip_metadata_api_check     = true
  skip_region_validation      = true
}
module "erx_signing" {
  source                     = "../../aws"
  name_prefix                = "kx-test"
  market                     = "EG"
  env                        = "test"
  account_id                 = "123456789012"
  signer_principal_arns      = ["arn:aws:iam::123456789012:role/kx-test-clinic-api"]
  break_glass_principal_arns = ["arn:aws:iam::123456789012:role/kx-break-glass"]
}
output "plan_config_for_clinic" { value = module.erx_signing.config_for_clinic }
