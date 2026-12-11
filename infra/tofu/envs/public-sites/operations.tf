# Release bucket, monitoring and backups. UNVERIFIED: `tofu validate` only; nothing is applied.

# The builds are public web files, so the host reads them without credentials. Only the deployer can write. Versioning keeps every published build.
resource "huaweicloud_obs_bucket" "releases" {
  bucket     = var.release_bucket
  acl        = "private"
  versioning = true
  tags       = local.tags
}
resource "huaweicloud_obs_bucket_policy" "releases_read" {
  bucket = huaweicloud_obs_bucket.releases.bucket
  policy = jsonencode({
    Statement = [{ Sid = "public-read-builds", Effect = "Allow", Principal = { ID = ["*"] }, Action = ["GetObject"], Resource = ["${var.release_bucket}/patient/*", "${var.release_bucket}/business/*"] }]
  })
}

resource "huaweicloud_smn_topic" "alerts" {
  name = "${local.name}-alerts"
  tags = local.tags
}
resource "huaweicloud_smn_subscription" "email" {
  topic_urn = huaweicloud_smn_topic.alerts.topic_urn
  protocol  = "email"
  endpoint  = var.alert_email # the address confirms the subscription from the e-mail it receives
}

resource "huaweicloud_ces_alarmrule" "host" {
  for_each             = { cpu = { metric = "cpu_util", op = ">", value = 85 }, network_silent = { metric = "network_incoming_bytes_aggregate_rate", op = "<=", value = 0 } }
  alarm_name           = "${local.name}-${replace(each.key, "_", "-")}"
  alarm_action_enabled = true
  metric {
    namespace = "SYS.ECS"
  }
  resources {
    dimensions {
      name  = "instance_id"
      value = huaweicloud_compute_instance.web.id
    }
  }
  condition {
    metric_name         = each.value.metric
    period              = 300
    filter              = "average"
    comparison_operator = each.value.op
    value               = each.value.value
    count               = 3
  }
  alarm_actions {
    type              = "notification"
    notification_list = [huaweicloud_smn_topic.alerts.topic_urn]
  }
}

# Daily server backup, one week kept. The sites can also be rebuilt from the bucket; certificates are issued again on their own.
resource "huaweicloud_cbr_policy" "daily" {
  name            = "${local.name}-daily"
  type            = "backup"
  backup_quantity = 7
  backup_cycle {
    days            = "SU,MO,TU,WE,TH,FR,SA"
    execution_times = ["01:00"]
  }
}
resource "huaweicloud_cbr_vault" "web" {
  name            = local.name
  type            = "server"
  protection_type = "backup"
  size            = 100
  tags            = local.tags
  resources {
    server_id = huaweicloud_compute_instance.web.id
  }
  policy {
    id = huaweicloud_cbr_policy.daily.id
  }
}

output "release_bucket" { value = huaweicloud_obs_bucket.releases.bucket }
