# kiorly.com and business.kiorly.com on Huawei Cloud (founder decision 11 Dec 2026: production in Huawei Cairo; UAE later on AWS, per country).
# One small host with a fixed public address, so the apex is an ordinary A record. UNVERIFIED: validated with `tofu validate` only; nothing is applied.
terraform {
  required_version = ">= 1.9.0"
  required_providers {
    huaweicloud = { source = "huaweicloud/huaweicloud", version = "~> 1.70" }
  }
  # state: copy envs/prod/backend.hcl.example and use its own key (public-sites), never another environment's
}

provider "huaweicloud" { region = var.region }

locals {
  name = "kx-pro-public"
  tags = { Env = "prod", Service = "public-sites", ManagedBy = "opentofu", DataClass = "public" }
}

module "network" {
  source      = "../../modules/network/huawei"
  name_prefix = local.name
  tags        = local.tags
  vpc_cidr    = "10.60.0.0/16"
}

resource "huaweicloud_networking_secgroup" "web" {
  name                 = "${local.name}-web"
  description          = "HTTP and HTTPS only. No SSH."
  delete_default_rules = true
}
resource "huaweicloud_networking_secgroup_rule" "in" {
  for_each          = toset(["80", "443"])
  security_group_id = huaweicloud_networking_secgroup.web.id
  direction         = "ingress"
  ethertype         = "IPv4"
  protocol          = "tcp"
  port_range_min    = tonumber(each.value)
  port_range_max    = tonumber(each.value)
  remote_ip_prefix  = "0.0.0.0/0"
}
resource "huaweicloud_networking_secgroup_rule" "out" {
  security_group_id = huaweicloud_networking_secgroup.web.id
  direction         = "egress"
  ethertype         = "IPv4"
  remote_ip_prefix  = "0.0.0.0/0"
}

data "huaweicloud_availability_zones" "this" {}
data "huaweicloud_compute_flavors" "small" {
  availability_zone = sort(data.huaweicloud_availability_zones.this.names)[0]
  performance_type  = "normal"
  cpu_core_count    = 1
  memory_size       = 2
}
data "huaweicloud_images_images" "ubuntu" {
  name_regex   = "^Ubuntu 24.04 server 64bit.*"
  visibility   = "public"
  architecture = "x86"
  sort_key     = "created_at"
}

resource "huaweicloud_vpc_eip" "web" {
  name = local.name
  publicip { type = "5_bgp" }
  bandwidth {
    share_type  = "PER"
    name        = local.name
    size        = 10
    charge_mode = "traffic"
  }
  tags = local.tags
  lifecycle { prevent_destroy = true } # the DNS A records point at this address
}

resource "huaweicloud_compute_instance" "web" {
  name               = local.name
  flavor_id          = data.huaweicloud_compute_flavors.small.ids[0]
  image_id           = data.huaweicloud_images_images.ubuntu.images[0].id
  availability_zone  = sort(data.huaweicloud_availability_zones.this.names)[0]
  security_group_ids = [huaweicloud_networking_secgroup.web.id]
  system_disk_type   = "GPSSD"
  system_disk_size   = 40
  tags               = local.tags
  network { uuid = module.network.public_subnet_ids[0] }
  user_data = templatefile("${path.module}/cloud-init.yaml.tftpl", {
    caddyfile = base64encode(file("${path.module}/Caddyfile"))
    patient   = base64encode(file("${path.module}/site/patient.html"))
    business  = base64encode(file("${path.module}/site/business.html"))
    puller    = base64encode(file("${path.module}/host/kiorly-release"))
    base      = base64encode("https://${var.release_bucket}.obs.${var.region}.myhuaweicloud.com")
  })
  # the holding pages travel in user_data; real builds arrive through release.sh without touching the host
  lifecycle { ignore_changes = [image_id] }
}

resource "huaweicloud_vpc_eip_associate" "web" {
  public_ip = huaweicloud_vpc_eip.web.address
  port_id   = huaweicloud_compute_instance.web.network[0].port
}

output "dns_records" {
  value = [
    "A     @         ${huaweicloud_vpc_eip.web.address}",
    "A     www       ${huaweicloud_vpc_eip.web.address}",
    "A     business  ${huaweicloud_vpc_eip.web.address}",
  ]
}
