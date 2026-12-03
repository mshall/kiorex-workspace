# Validate-only example (kx-test on AWS). Fake provider settings, so even an accidental plan reaches no account. NEVER apply this.
terraform {
  required_version = ">= 1.9.0"
  required_providers {
    aws = { source = "hashicorp/aws", version = "~> 5.80" }
  }
}
provider "aws" {
  region                      = "eu-central-1"
  access_key                  = "plan-only"
  secret_key                  = "plan-only"
  skip_credentials_validation = true
  skip_requesting_account_id  = true
  skip_metadata_api_check     = true
  skip_region_validation      = true
}
module "payment_secrets" {
  source            = "../../aws"
  name_prefix       = "kx-test"
  env               = "test"
  reader_principals = ["kx-test-platform-api-task"]
}
output "workload_binding" { value = module.payment_secrets.workload_binding }
output "reference_prefix" { value = module.payment_secrets.reference_prefix }
