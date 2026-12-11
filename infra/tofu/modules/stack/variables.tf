variable "provider_name" {
  type        = string
  description = "Cloud this environment runs on: aws | huawei. The ONLY switch; every capability module has the same interface on both."
  validation {
    condition     = contains(["aws", "huawei"], var.provider_name)
    error_message = "provider_name must be aws or huawei."
  }
}
variable "env_id" {
  type        = string
  description = "Registry environment id: test | pilot | prod (dev and staging are reserved names, not provisioned)."
  validation {
    condition     = contains(["test", "pilot", "prod"], var.env_id)
    error_message = "Only test, pilot and prod are provisioned (ADR-059)."
  }
}
variable "registry_file" {
  type        = string
  description = "Path to _docs/registry/service-url-registry.yaml (the single source of truth for hosts)."
}
variable "region" {
  type        = string
  description = "Cloud region of the data plane (AWS region or Huawei region id). Verify Egypt residency yourself for Huawei."
}
variable "tags" {
  type    = map(string)
  default = {}
}

# ---- what is deployed ---------------------------------------------------------------------------------------------------------------
variable "services" {
  type = map(object({
    type        = string                     # api = gateway/idp behind the CDN, routed by header; static = web bundle in object storage
    with_api    = optional(bool, true)       # static only: also proxy same-origin /api/* to the host
    api_paths   = optional(list(string), []) # static with_api only: extra path patterns routed to the host besides /api/* (e.g. /marketplace/* for the signed partner API)
    api_service = optional(string, "")       # static with_api only: X-Kx-Service value the origin routes on; empty = the service id itself (set it when the host serves another service's app, e.g. kiorly.admin -> kiorex.admin)
    redirect_to_service = optional(string, "")  # page visits answer 302 to that service (a retired host); /api, assets and /.well-known are served as before
    rewrite     = optional(string, "spa")    # spa = any path without a dot serves /index.html; directory = /x/ and /x serve /x/index.html (multi-page sites) and missing pages answer /404.html
    idp_proxy   = optional(bool, false)      # static only (AWS): same-origin /idp/* is sent to the Passport origin with the /idp prefix removed (Kiorly Home: the Passport workspaces call has no CORS)
    indexable   = optional(bool, false)      # static only (AWS): this host MAY be indexed by search engines (public marketing site). Everything else always sends X-Robots-Tag noindex, even in production. Only effective when edge.noindex is false (the environment is a launch environment)
  }))
  description = "Registry service ids this environment deploys. Hostnames come from the registry, never from here."
  validation {
    condition     = alltrue([for s in values(var.services) : contains(["api", "static"], s.type)])
    error_message = "service type must be api or static."
  }
}
variable "images" {
  type        = list(string)
  description = "Container image names to create repositories for (built from each product repo's Dockerfile)."
}
variable "databases" {
  type        = list(string)
  description = "One database (and one secret bag) per product: platform, passport, pharmacy, lab."
}

# ---- custom domains -----------------------------------------------------------------------------------------------------------------
variable "enable_custom_domains" {
  type        = bool
  default     = false
  description = "false: run on default CDN host names (no certificates, no DNS records). true: certificates + DNS records + CDN aliases from the registry. Needs the registrar NS delegation first."
}
variable "create_dns_zones" {
  type        = bool
  default     = true
  description = "Create the hosted zones so the founder can read the NS values early. Costs about USD 0.50 per zone per month."
}

# ---- sizing -------------------------------------------------------------------------------------------------------------------------
variable "compute" {
  type = object({
    instance_type  = optional(string, "t4g.medium")
    vcpus          = optional(number, 2)
    memory_gb      = optional(number, 4)
    arch           = optional(string, "arm64")
    root_volume_gb = optional(number, 30)
    host_count     = optional(number, 1)
    key_pair       = optional(string, "")
    deploy_mode    = optional(string, "ssm")
  })
  default = {}
}
variable "database" {
  type = object({
    mode                    = optional(string, "host")
    data_volume_gb          = optional(number, 20)
    snapshot_retention_days = optional(number, 7)
    backup_retention_days   = optional(number, 30)
    managed_instance_class  = optional(string, "db.t4g.micro")
    managed_storage_gb      = optional(number, 20)
    managed_multi_az        = optional(bool, false)
    managed_backup_days     = optional(number, 7)
    managed_password_secret = optional(string, "")
    engine_version          = optional(string, "16")
  })
  default = {}
}
variable "network" {
  type = object({
    vpc_cidr = optional(string, "10.40.0.0/16")
  })
  default = {}
}
variable "edge" {
  type = object({
    price_class    = optional(string, "PriceClass_100")
    waf_enabled    = optional(bool, false)
    waf_rate_limit = optional(number, 1000)
    noindex        = optional(bool, true)
  })
  default = {}
}
variable "origin_allow_cidrs" {
  type        = list(string)
  default     = []
  description = "Huawei (and any cidrs mode): sources allowed to reach the origin port. Ignored on AWS (CloudFront prefix list)."
}

# ---- operations ---------------------------------------------------------------------------------------------------------------------
variable "alert_emails" {
  type        = list(string)
  default     = []
  description = "Budget and alarm recipients. Empty list = no subscriptions (budget and alarms are skipped when empty)."
}
variable "monthly_budget_usd" {
  type    = number
  default = 60
}
variable "budget_scope" {
  type    = string
  default = "tag"
}
variable "github_repos" {
  type        = list(string)
  default     = []
  description = "owner/name of the product repos allowed to deploy this environment through GitHub OIDC (AWS)."
}
variable "create_github_oidc_provider" {
  type    = bool
  default = false
}
variable "clinic_distribution_id" {
  type        = string
  default     = ""
  description = "READ-ONLY reference to the live Clinic CloudFront distribution (managed by its own CDK stack). Used only by a data source; never imported, modified or destroyed."
}

# ---- eRx signing key (ADR-066, backlog P1-6). OFF by default: nothing is created until a human sets enabled = true in an env and applies. One key per market and environment.
variable "erx_signing" {
  type = object({
    enabled                    = bool
    market                     = optional(string, "EG")
    account_id                 = optional(string, "")
    signer_principal_arns      = optional(list(string), [])
    signer_agency_ids          = optional(list(string), [])
    break_glass_principal_arns = optional(list(string), [])
  })
  default     = { enabled = false }
  description = "The asymmetric key that signs electronic prescriptions. A paid resource: creating it is a human step. AWS uses signer_principal_arns and account_id, Huawei uses signer_agency_ids."
}

# ---- managed DICOM archive object storage (ADR-105); off unless the environment opts in --------------------------------------------
variable "enable_imaging_archive" {
  type        = bool
  default     = false
  description = "true creates the private, KMS-encrypted, versioned imaging bucket (S3 or OBS) the Orthanc archive writes to, and gives the host role access."
}
variable "imaging_archive" {
  type = object({
    infrequent_after_days = optional(number, 90)
    archive_after_days    = optional(number) # AWS default 365 (Glacier Instant Retrieval), Huawei default 0 (COLD needs a restore)
    expire_after_days     = optional(number) # null = never deleted by lifecycle (set only from the market's legal retention period)
    huawei_kms_key_id     = optional(string, "")
  })
  default = {}
}
